"""End-to-end backend tests for ShelfMind (auth, scoring, books, rooms, security)."""

from __future__ import annotations

import os
import tempfile
import uuid

# Use an isolated temporary SQLite DB before importing backend.main
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["SOLO_SHIP_DB_PATH"] = _tmp_db.name
os.environ["DATABASE_URL"] = ""

from fastapi.testclient import TestClient  # noqa: E402

from backend.main import app  # noqa: E402
from backend.services.scoring import (  # noqa: E402
    ReaderBookStats,
    book_scale_factor,
    overall_leaderboard,
    per_book_score,
)


def _uid() -> str:
    return uuid.uuid4().hex[:6]


def test_security_headers_and_health() -> None:
    client = TestClient(app)
    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"

    books_res = client.get("/api/books")
    assert books_res.status_code == 200
    assert "no-store" in books_res.headers.get("Cache-Control", "")


def test_books_loaded_from_real_files() -> None:
    client = TestClient(app)
    res = client.get("/api/books")
    assert res.status_code == 200
    books = res.json()
    titles = {b["title"] for b in books}
    assert len(books) == 5
    assert "Meditations" in titles
    assert "The Art of War" in titles
    assert "Siddhartha" in titles
    for book in books:
        assert len(book["sections"]) >= 1
        assert len(book["sections"][0]["text"]) > 100


def test_scoring_rewards_recall_quality_and_scales_fairly() -> None:
    assert book_scale_factor(300) > book_scale_factor(100)
    assert book_scale_factor(10) >= 0.65

    high_recall = ReaderBookStats("alice", "b1", page_count=120, recall_accuracy=0.95, verified_sessions=4, streak_days=10)
    low_recall = ReaderBookStats("bob", "b1", page_count=400, recall_accuracy=0.35, verified_sessions=4, streak_days=10)
    assert per_book_score(high_recall) > per_book_score(low_recall)

    board = overall_leaderboard({"alice": [high_recall], "bob": [low_recall]})
    assert board[0]["username"] == "alice"
    assert board[0]["rank"] == 1
    assert board[1]["username"] == "bob"
    assert board[1]["rank"] == 2


def test_auth_lifecycle_zero_pii() -> None:
    client = TestClient(app)
    uname = f"reader_{_uid()}"
    pw = "StrongPass123"
    new_pw = "NewStrongPass456"

    # Weak password rejected
    weak = client.post("/api/auth/register", json={"username": uname, "password": "short"})
    assert weak.status_code in (400, 422)

    reg = client.post("/api/auth/register", json={"username": uname, "password": pw, "preferred_lang": "en"})
    assert reg.status_code == 200
    body = reg.json()
    assert body["username"] == uname
    recovery_code = body["recovery_code"]
    assert recovery_code and recovery_code.startswith("SM-")

    # Duplicate username rejected
    dup = client.post("/api/auth/register", json={"username": uname, "password": pw})
    assert dup.status_code == 409

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == uname

    # Reset password with one-time recovery code rotates code and bumps token_version
    rst = client.post(
        "/api/auth/reset-password",
        json={"username": uname, "recovery_code": recovery_code, "new_password": new_pw},
    )
    assert rst.status_code == 200
    assert rst.json()["recovery_code"] != recovery_code

    # Logout-all revokes active session
    out_all = client.post("/api/auth/logout-all")
    assert out_all.status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    # Old password no longer works; new password works
    assert client.post("/api/auth/login", json={"username": uname, "password": pw}).status_code == 401
    login = client.post("/api/auth/login", json={"username": uname, "password": new_pw})
    assert login.status_code == 200
    assert login.json()["username"] == uname


def test_private_room_invite_and_approval_flow() -> None:
    owner_client = TestClient(app)
    friend_client = TestClient(app)
    stranger_client = TestClient(app)

    owner_name = f"owner_{_uid()}"
    friend_name = f"friend_{_uid()}"
    stranger_name = f"stranger_{_uid()}"

    assert owner_client.post("/api/auth/register", json={"username": owner_name, "password": "Password123!"}).status_code == 200
    friend_id = friend_client.post("/api/auth/register", json={"username": friend_name, "password": "Password123!"}).json()["id"]
    assert stranger_client.post("/api/auth/register", json={"username": stranger_name, "password": "Password123!"}).status_code == 200

    room_res = owner_client.post("/api/rooms", json={"name": "Stoic Circle", "book_id": "meditations"})
    assert room_res.status_code == 200
    room = room_res.json()
    room_id = room["id"]
    invite_code = room["invite_code"]

    # Public invite preview works
    preview = stranger_client.get(f"/api/rooms/invite/{invite_code}")
    assert preview.status_code == 200
    assert preview.json()["name"] == "Stoic Circle"

    # Friend requests to join
    req = friend_client.post(f"/api/rooms/invite/{invite_code}/request")
    assert req.status_code == 200
    assert req.json()["status"] == "pending"

    # Stranger cannot view room leaderboard
    denied = stranger_client.get(f"/api/rooms/{room_id}/leaderboard")
    assert denied.status_code == 403

    # Owner accepts friend
    approve = owner_client.post(f"/api/rooms/{room_id}/members/{friend_id}/respond", json={"action": "accept"})
    assert approve.status_code == 200
    assert approve.json()["status"] == "accepted"

    # Friend can now view the room leaderboard
    lb = friend_client.get(f"/api/rooms/{room_id}/leaderboard")
    assert lb.status_code == 200
    names = {e["username"] for e in lb.json()["entries"]}
    assert owner_name in names
    assert friend_name in names
