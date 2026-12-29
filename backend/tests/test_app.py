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


def test_streak_persistence_increment_and_reset() -> None:
    from datetime import date, timedelta

    from backend.db.database import get_conn
    from backend.store import store

    client = TestClient(app)
    uname = f"streak_{_uid()}"
    reg = client.post("/api/auth/register", json={"username": uname, "password": "StrongPass123"})
    assert reg.status_code == 200

    today = date.today()
    yesterday_iso = (today - timedelta(days=1)).isoformat()
    three_days_ago_iso = (today - timedelta(days=3)).isoformat()

    # Registration sets last_read_date to today and streak_days/best_streak_days to 1
    with get_conn() as conn:
        row = conn.execute(
            "SELECT streak_days, best_streak_days, last_read_date FROM users WHERE lower(username) = lower(?)",
            (uname,),
        ).fetchone()
    assert int(row["streak_days"]) == 1
    assert int(row["best_streak_days"]) == 1
    assert str(row["last_read_date"])[:10] == today.isoformat()

    # Simulate returning the next day after a cold start (in-memory cache cleared)
    with get_conn() as conn:
        conn.execute(
            "UPDATE users SET last_read_date = ? WHERE lower(username) = lower(?)",
            (yesterday_iso, uname),
        )
        conn.commit()
    store.users.pop(uname, None)
    store.reader_book_stats.pop(uname, None)

    sess = client.post("/api/session", json={"username": uname, "preferred_language": "en-IN"})
    assert sess.status_code == 200
    assert sess.json()["streak_days"] == 2

    with get_conn() as conn:
        row = conn.execute(
            "SELECT streak_days, best_streak_days, last_read_date FROM users WHERE lower(username) = lower(?)",
            (uname,),
        ).fetchone()
    assert int(row["streak_days"]) == 2
    assert int(row["best_streak_days"]) == 2
    assert str(row["last_read_date"])[:10] == today.isoformat()

    # Same-day reload stays idempotent at 2
    store.users.pop(uname, None)
    store.reader_book_stats.pop(uname, None)
    sess2 = client.post("/api/session", json={"username": uname, "preferred_language": "en-IN"})
    assert sess2.status_code == 200
    assert sess2.json()["streak_days"] == 2

    # Missing a day resets streak_days to 1 while preserving best_streak_days = 2
    with get_conn() as conn:
        conn.execute(
            "UPDATE users SET last_read_date = ? WHERE lower(username) = lower(?)",
            (three_days_ago_iso, uname),
        )
        conn.commit()
    store.users.pop(uname, None)
    store.reader_book_stats.pop(uname, None)

    sess3 = client.post("/api/session", json={"username": uname, "preferred_language": "en-IN"})
    assert sess3.status_code == 200
    assert sess3.json()["streak_days"] == 1

    with get_conn() as conn:
        row = conn.execute(
            "SELECT streak_days, best_streak_days, last_read_date FROM users WHERE lower(username) = lower(?)",
            (uname,),
        ).fetchone()
    assert int(row["streak_days"]) == 1
    assert int(row["best_streak_days"]) == 2
    assert str(row["last_read_date"])[:10] == today.isoformat()


def test_overall_leaderboard_includes_all_registered_users() -> None:
    client = TestClient(app)
    uname = f"newbie_{_uid()}"
    reg = client.post("/api/auth/register", json={"username": uname, "password": "StrongPass123"})
    assert reg.status_code == 200

    res = client.get("/api/leaderboards/overall")
    assert res.status_code == 200
    data = res.json()
    names = [e["username"] for e in data["entries"]]
    assert uname in names
    assert data["total_readers"] == len(data["entries"])
    assert [e["rank"] for e in data["entries"]] == list(range(1, len(data["entries"]) + 1))

    me_entry = next(e for e in data["entries"] if e["username"] == uname)
    assert me_entry["score"] == 0.0
    assert me_entry["streak_days"] >= 1


def test_demo_judge_login_idempotent_and_safe() -> None:
    client = TestClient(app)
    res1 = client.post("/api/auth/demo")
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["username"] == "hackathon_judge"
    assert body1.get("access_token") is None
    assert "password_hash" not in body1
    assert body1.get("recovery_code") is None

    # Repeat click reuses the same judge account cleanly
    res2 = client.post("/api/auth/demo")
    assert res2.status_code == 200
    assert res2.json()["id"] == body1["id"]

    # Session cookie grants access to /api/auth/me
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == "hackathon_judge"


def test_dictionary_define_endpoint_auth_and_validation() -> None:
    anon = TestClient(app)
    unauth = anon.post("/api/dictionary/define", json={"word": "virtue"})
    assert unauth.status_code == 401

    client = TestClient(app)
    login = client.post("/api/auth/demo")
    assert login.status_code == 200

    res = client.post(
        "/api/dictionary/define",
        json={"word": "  ", "context": "Test sentence.", "target_language": "en-IN"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["found"] is False
    assert "meaning" in body
