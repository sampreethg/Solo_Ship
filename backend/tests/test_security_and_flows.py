"""Security, exposure, and end-to-end flow regression tests for ShelfMind (M3)."""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

import pytest

# Configure isolated local test environment before importing backend modules
if "SOLO_SHIP_DB_PATH" not in os.environ:
    _tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    _tmp_db.close()
    os.environ["SOLO_SHIP_DB_PATH"] = _tmp_db.name

os.environ.setdefault("DATABASE_URL", " ")
os.environ.setdefault("SARVAM_API_KEY", " ")
os.environ.setdefault("SUPABASE_URL", " ")
os.environ.setdefault("SUPABASE_SERVICE_ROLE_KEY", " ")

from fastapi.testclient import TestClient  # noqa: E402

import backend.main as main_mod  # noqa: E402
from backend.config import settings  # noqa: E402
from backend.main import app  # noqa: E402
from backend.routes import auth as auth_mod  # noqa: E402
from backend.store import store  # noqa: E402

_REPO_ROOT = Path(__file__).resolve().parents[2]
_STRONG_PW = "StrongPass123!"
_PUBLIC_CLASSICS = {
    "meditations",
    "the-art-of-war",
    "the-prince",
    "siddhartha",
    "as-a-man-thinketh",
}

_MINIMAL_PDF = (
    b"%PDF-1.4\n"
    b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
    b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
    b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
    b"/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n"
    b"4 0 obj << /Length 68 >> stream\n"
    b"BT /F1 12 Tf 72 720 Td (Stoic virtue guides every rational human action.) Tj ET\n"
    b"endstream endobj\n"
    b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
    b"xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n"
    b"0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n"
    b"0000000359 00000 n \n"
    b"trailer << /Size 6 /Root 1 0 R >>\nstartxref\n429\n%%EOF\n"
)


def _uid() -> str:
    return uuid.uuid4().hex[:8]


def _register_user(
    client: TestClient,
    username: str | None = None,
    password: str = _STRONG_PW,
    preferred_lang: str = "en",
) -> tuple[str, dict]:
    uname = username or f"sec_{_uid()}"
    res = client.post(
        "/api/auth/register",
        json={"username": uname, "password": password, "preferred_lang": preferred_lang},
    )
    assert res.status_code == 200, res.text
    return uname, res.json()


@pytest.fixture(autouse=True)
def _isolate_runtime_state():
    """Keep Sarvam/Supabase in local mock mode and clean transient rate/book state per test."""
    orig_sarvam = settings.sarvam_api_key
    orig_supa_url = settings.supabase_url
    orig_supa_key = settings.supabase_service_role_key
    orig_trust_proxy = settings.trust_proxy_headers
    settings.sarvam_api_key = ""
    settings.supabase_url = ""
    settings.supabase_service_role_key = ""
    settings.trust_proxy_headers = False
    main_mod._rate_buckets.clear()
    try:
        yield
    finally:
        settings.sarvam_api_key = orig_sarvam
        settings.supabase_url = orig_supa_url
        settings.supabase_service_role_key = orig_supa_key
        settings.trust_proxy_headers = orig_trust_proxy
        main_mod._rate_buckets.clear()
        auth_mod._failed_attempts.clear()
        auth_mod._locked_until.clear()


def test_unauthenticated_endpoints_require_auth() -> None:
    client = TestClient(app)
    checks = [
        ("POST", "/api/session", {"json": {"username": "someone", "preferred_language": "en-IN"}}),
        (
            "POST",
            "/api/books/ingest",
            {
                "json": {
                    "title": "Secret Notes",
                    "author": "Anon",
                    "page_count": 10,
                    "source_language": "en-IN",
                    "content": "Enough content here to satisfy minimum length requirement for ingestion.",
                }
            },
        ),
        (
            "POST",
            "/api/books/ingest/pdf",
            {
                "data": {"title": "Secret PDF", "author": "Anon", "source_language": "en-IN"},
                "files": {"file": ("notes.pdf", _MINIMAL_PDF, "application/pdf")},
            },
        ),
        (
            "POST",
            "/api/recall/generate",
            {"json": {"book_id": "meditations", "target_language": "en-IN", "num_questions": 2}},
        ),
        (
            "POST",
            "/api/recall/submit",
            {"json": {"session_id": "rs-nonexistent", "answers": [{"question_id": "q1", "answer": "virtue"}]}},
        ),
        (
            "POST",
            "/api/narrate",
            {"json": {"book_id": "meditations", "section_id": "meditations-1", "target_language": "en-IN"}},
        ),
        (
            "POST",
            "/api/recall/transcribe",
            {
                "data": {"language_code": "en-IN"},
                "files": {"file": ("recall.webm", b"OggS\x00\x02audio-data", "audio/webm")},
            },
        ),
        ("GET", "/api/leaderboards/overall", {}),
        ("GET", "/api/leaderboards/book/meditations", {}),
        ("GET", "/api/progress", {}),
        ("PATCH", "/api/auth/preferences", {"json": {"preferred_lang": "ta-IN"}}),
    ]

    for method, path, kwargs in checks:
        res = client.request(method, path, **kwargs)
        assert res.status_code == 401, f"{method} {path} returned {res.status_code}: {res.text}"


def test_auth_responses_never_expose_access_token() -> None:
    client = TestClient(app)
    uname, reg_body = _register_user(client)
    assert reg_body.get("access_token") is None
    assert "access_token" not in reg_body or reg_body["access_token"] is None
    recovery_code = reg_body["recovery_code"]

    login_res = client.post("/api/auth/login", json={"username": uname, "password": _STRONG_PW})
    assert login_res.status_code == 200
    assert login_res.json().get("access_token") is None

    reset_res = client.post(
        "/api/auth/reset-password",
        json={"username": uname, "recovery_code": recovery_code, "new_password": "ResetStrongPass789!"},
    )
    assert reset_res.status_code == 200
    assert reset_res.json().get("access_token") is None


def test_logout_all_and_reset_password_revoke_room_and_recall_tokens() -> None:
    # 1. logout-all revokes existing Bearer/cookie tokens across rooms and recall
    c1 = TestClient(app)
    uname1, _ = _register_user(c1)
    token1 = c1.cookies.get("solo_ship_session")
    assert token1

    room_res = c1.post("/api/rooms", json={"name": "Revocation Room", "book_id": "meditations"})
    assert room_res.status_code == 200
    room_id = room_res.json()["id"]

    stale_client = TestClient(app)
    stale_headers = {"Authorization": f"Bearer {token1}"}
    assert stale_client.get("/api/rooms", headers=stale_headers).status_code == 200

    assert c1.post("/api/auth/logout-all").status_code == 200

    for method, path, kwargs in [
        ("GET", "/api/rooms", {}),
        ("GET", f"/api/rooms/{room_id}/members", {}),
        ("GET", f"/api/rooms/{room_id}/leaderboard", {}),
        ("POST", "/api/recall/generate", {"json": {"book_id": "meditations", "num_questions": 1}}),
    ]:
        res = stale_client.request(method, path, headers=stale_headers, **kwargs)
        assert res.status_code == 401, f"Stale token after logout-all worked on {path}: {res.status_code}"

    # 2. reset-password also bumps token_version and revokes prior tokens
    c2 = TestClient(app)
    uname2, reg2 = _register_user(c2)
    token2 = c2.cookies.get("solo_ship_session")
    assert token2
    room2 = c2.post("/api/rooms", json={"name": "Reset Revoke Room", "book_id": "meditations"}).json()
    room2_id = room2["id"]

    reset_client = TestClient(app)
    rst = reset_client.post(
        "/api/auth/reset-password",
        json={
            "username": uname2,
            "recovery_code": reg2["recovery_code"],
            "new_password": "BrandNewPass999!",
        },
    )
    assert rst.status_code == 200

    stale2 = TestClient(app)
    old_headers = {"Authorization": f"Bearer {token2}"}
    for path in (
        "/api/rooms",
        f"/api/rooms/{room2_id}/members",
        f"/api/rooms/{room2_id}/leaderboard",
    ):
        assert stale2.get(path, headers=old_headers).status_code == 401
    assert (
        stale2.post(
            "/api/recall/generate",
            headers=old_headers,
            json={"book_id": "meditations", "num_questions": 1},
        ).status_code
        == 401
    )


def test_cross_user_impersonation_and_recall_replay_blocked() -> None:
    user_a = TestClient(app)
    user_b = TestClient(app)
    uname_a, _ = _register_user(user_a)
    uname_b, _ = _register_user(user_b)

    gen = user_a.post(
        "/api/recall/generate",
        json={"book_id": "meditations", "target_language": "en-IN", "num_questions": 2},
    )
    assert gen.status_code == 200
    sess = gen.json()
    sid = sess["session_id"]
    answers = [{"question_id": q["question_id"], "answer": "Marcus Aurelius teaches self-mastery and reason."} for q in sess["questions"]]

    # User B cannot generate on behalf of User A
    spoof_gen = user_b.post(
        "/api/recall/generate",
        json={"username": uname_a, "book_id": "meditations", "num_questions": 1},
    )
    assert spoof_gen.status_code == 403

    # User B cannot submit User A's session_id
    hijack = user_b.post(
        "/api/recall/submit",
        json={"session_id": sid, "answers": answers},
    )
    assert hijack.status_code == 403

    # User A cannot submit with mismatched username payload
    mismatch = user_a.post(
        "/api/recall/submit",
        json={"session_id": sid, "username": uname_b, "answers": answers},
    )
    assert mismatch.status_code == 403

    # Valid submission succeeds once
    ok = user_a.post("/api/recall/submit", json={"session_id": sid, "answers": answers})
    assert ok.status_code == 200

    # Replay on same session_id returns 409 Conflict
    replay = user_a.post("/api/recall/submit", json={"session_id": sid, "answers": answers})
    assert replay.status_code == 409


def test_user_ingested_books_are_owner_scoped_while_classics_remain_public() -> None:
    owner = TestClient(app)
    other = TestClient(app)
    anon = TestClient(app)

    _register_user(owner)
    _register_user(other)

    text_res = owner.post(
        "/api/books/ingest",
        json={
            "title": "Owner Private Treatise",
            "author": "Private Author",
            "page_count": 24,
            "source_language": "en-IN",
            "content": "Discipline of perception and deliberate action shapes character every single morning.",
        },
    )
    assert text_res.status_code == 200
    text_book = text_res.json()
    text_bid = text_book["book_id"]
    text_sec = text_book["sections"][0]["section_id"]

    pdf_res = owner.post(
        "/api/books/ingest/pdf",
        data={"title": "Owner Private PDF", "author": "Private Author", "source_language": "en-IN"},
        files={"file": ("private.pdf", _MINIMAL_PDF, "application/pdf")},
    )
    assert pdf_res.status_code == 200
    pdf_book = pdf_res.json()
    pdf_bid = pdf_book["book_id"]
    pdf_sec = pdf_book["sections"][0]["section_id"]

    try:
        # Owner sees classics + both private books
        owner_ids = {b["book_id"] for b in owner.get("/api/books?include_text=false").json()}
        assert _PUBLIC_CLASSICS.issubset(owner_ids)
        assert text_bid in owner_ids
        assert pdf_bid in owner_ids

        # Other user and anonymous user do NOT see owner's private books, but still see the 5 classics
        other_ids = {b["book_id"] for b in other.get("/api/books?include_text=false").json()}
        anon_ids = {b["book_id"] for b in anon.get("/api/books?include_text=false").json()}
        assert _PUBLIC_CLASSICS.issubset(other_ids)
        assert _PUBLIC_CLASSICS.issubset(anon_ids)
        assert text_bid not in other_ids and pdf_bid not in other_ids
        assert text_bid not in anon_ids and pdf_bid not in anon_ids

        # Unauthenticated access to public classic section still succeeds; private book fails 401
        assert anon.get("/api/books/meditations/sections/meditations-1").status_code == 200
        assert anon.get(f"/api/books/{text_bid}/sections/{text_sec}").status_code == 401
        assert anon.get(f"/api/books/{pdf_bid}/sections/{pdf_sec}").status_code == 401

        # Other authenticated user gets 403 across section, recall, narrate, and book leaderboard
        for bid, sec in ((text_bid, text_sec), (pdf_bid, pdf_sec)):
            assert other.get(f"/api/books/{bid}/sections/{sec}").status_code == 403
            assert other.post("/api/recall/generate", json={"book_id": bid, "section_id": sec}).status_code == 403
            assert other.post("/api/narrate", json={"book_id": bid, "section_id": sec, "target_language": "en-IN"}).status_code == 403
            assert other.get(f"/api/leaderboards/book/{bid}").status_code == 403
    finally:
        store.books.pop(text_bid, None)
        store.books.pop(pdf_bid, None)


def test_input_validation_and_preference_normalization() -> None:
    client = TestClient(app)
    _register_user(client)

    # Non-PDF bytes and corrupted PDF return 400 (never 500)
    non_pdf = client.post(
        "/api/books/ingest/pdf",
        data={"title": "Not a PDF", "author": "Anon", "source_language": "en-IN"},
        files={"file": ("fake.pdf", b"plain text pretending to be pdf", "application/pdf")},
    )
    assert non_pdf.status_code == 400

    corrupt_pdf = client.post(
        "/api/books/ingest/pdf",
        data={"title": "Corrupt PDF", "author": "Anon", "source_language": "en-IN"},
        files={"file": ("broken.pdf", b"%PDF-1.4\n%%%broken-xref-garbage", "application/pdf")},
    )
    assert corrupt_pdf.status_code == 400

    # Unknown Bulbul speaker returns 422
    bad_speaker = client.post(
        "/api/narrate",
        json={
            "book_id": "meditations",
            "section_id": "meditations-1",
            "target_language": "en-IN",
            "speaker": "unknown_speaker_xyz",
        },
    )
    assert bad_speaker.status_code == 422

    # Invalid preferred_lang returns 422
    bad_lang = client.patch("/api/auth/preferences", json={"preferred_lang": "fr-FR"})
    assert bad_lang.status_code == 422

    # Locale normalization on PATCH /api/auth/preferences
    for raw_locale, expected_db_lang in (("ta-IN", "ta"), ("hi-IN", "hi"), ("en-IN", "en")):
        pref_res = client.patch("/api/auth/preferences", json={"preferred_lang": raw_locale, "theme_pref": "dark"})
        assert pref_res.status_code == 200
        assert pref_res.json()["preferred_lang"] == expected_db_lang
        assert pref_res.json()["theme_pref"] == "dark"


def test_untrusted_origin_blocked_across_mutating_endpoints() -> None:
    client = TestClient(app)
    _register_user(client)

    evil_headers = {"Origin": "https://evil.example"}
    mutating_calls = [
        ("POST", "/api/auth/register", {"json": {"username": f"x_{_uid()}", "password": _STRONG_PW}}),
        ("POST", "/api/auth/login", {"json": {"username": "nonexistent", "password": _STRONG_PW}}),
        ("POST", "/api/auth/logout", {}),
        ("POST", "/api/rooms", {"json": {"name": "CSRF Room", "book_id": "meditations"}}),
        ("POST", "/api/recall/generate", {"json": {"book_id": "meditations", "num_questions": 1}}),
    ]
    for method, path, kwargs in mutating_calls:
        res = client.request(method, path, headers=evil_headers, **kwargs)
        assert res.status_code == 403, f"Untrusted Origin allowed on {method} {path}: {res.status_code}"


def test_xff_spoof_does_not_bypass_lockout_and_429_preserves_cors() -> None:
    client = TestClient(app)
    uname, _ = _register_user(client)
    allowed_origin = "http://localhost:3000"

    # 1. Spoofing X-Forwarded-For must NOT reset brute-force login lockout when trust_proxy_headers=False
    for idx in range(5):
        bad = client.post(
            "/api/auth/login",
            headers={"Origin": allowed_origin, "X-Forwarded-For": f"198.51.100.{idx + 1}"},
            json={"username": uname, "password": "WrongPassword123"},
        )
        assert bad.status_code == 401

    locked = client.post(
        "/api/auth/login",
        headers={"Origin": allowed_origin, "X-Forwarded-For": "203.0.113.99"},
        json={"username": uname, "password": _STRONG_PW},
    )
    assert locked.status_code == 429
    assert locked.headers.get("access-control-allow-origin") == allowed_origin

    # 2. AI endpoint rate-limit 429 retains CORS headers, while OPTIONS preflight is never rate-limited
    main_mod._rate_buckets.clear()
    for _ in range(main_mod._RATE_MAX_AI):
        r = client.post(
            "/api/narrate",
            headers={"Origin": allowed_origin},
            json={"book_id": "meditations", "section_id": "meditations-1", "target_language": "en-IN"},
        )
        assert r.status_code == 200

    limited = client.post(
        "/api/narrate",
        headers={"Origin": allowed_origin},
        json={"book_id": "meditations", "section_id": "meditations-1", "target_language": "en-IN"},
    )
    assert limited.status_code == 429
    assert limited.headers.get("access-control-allow-origin") == allowed_origin

    preflight = client.options(
        "/api/narrate",
        headers={
            "Origin": allowed_origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers.get("access-control-allow-origin") == allowed_origin


def test_production_secret_guard_and_docs_disabled() -> None:
    tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp_db.close()
    try:
        base_env = os.environ.copy()
        base_env["ENV"] = "production"
        base_env["SOLO_SHIP_DB_PATH"] = tmp_db.name
        base_env["DATABASE_URL"] = " "
        base_env["SARVAM_API_KEY"] = " "

        # Empty SOLO_SHIP_SESSION_SECRET in production must raise RuntimeError
        bad_env = dict(base_env)
        bad_env["SOLO_SHIP_SESSION_SECRET"] = " "
        fail_proc = subprocess.run(
            [sys.executable, "-c", "import backend.main"],
            cwd=str(_REPO_ROOT),
            env=bad_env,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert fail_proc.returncode != 0
        assert "RuntimeError" in fail_proc.stderr
        assert "SOLO_SHIP_SESSION_SECRET" in fail_proc.stderr

        # Strong secret in production starts cleanly and disables /docs, /redoc, /openapi.json
        good_env = dict(base_env)
        good_env["SOLO_SHIP_SESSION_SECRET"] = "prod-secret-for-automated-verification-only-12345"
        ok_proc = subprocess.run(
            [
                sys.executable,
                "-c",
                (
                    "from fastapi.testclient import TestClient; "
                    "from backend.main import app; "
                    "c = TestClient(app); "
                    "assert c.get('/health').status_code == 200; "
                    "assert c.get('/docs').status_code == 404; "
                    "assert c.get('/redoc').status_code == 404; "
                    "assert c.get('/openapi.json').status_code == 404"
                ),
            ],
            cwd=str(_REPO_ROOT),
            env=good_env,
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert ok_proc.returncode == 0, ok_proc.stderr
    finally:
        try:
            os.unlink(tmp_db.name)
        except OSError:
            pass


def test_cold_start_db_hydration_preserves_sessions_and_room_leaderboard() -> None:
    owner = TestClient(app)
    uname, _ = _register_user(owner)

    room = owner.post("/api/rooms", json={"name": "Cold Start Room", "book_id": "meditations"}).json()
    room_id = room["id"]

    # Complete first recall session (include expected keywords so recall is verified)
    gen1 = owner.post("/api/recall/generate", json={"book_id": "meditations", "num_questions": 2}).json()
    ans1 = [
        {
            "question_id": q["question_id"],
            "answer": " ".join(q.get("expected_keywords") or ["duty", "reason", "virtue"])
            + " Marcus Aurelius reflects on self-mastery and character.",
        }
        for q in gen1["questions"]
    ]
    sub1 = owner.post("/api/recall/submit", json={"session_id": gen1["session_id"], "answers": ans1})
    assert sub1.status_code == 200
    assert sub1.json()["verified"] is True
    first_verified = sub1.json()["updated_profile"]["verified_sessions"]
    assert first_verified == 1

    # Simulate cold-start / server restart by clearing in-memory caches
    store.users.pop(uname, None)
    store.reader_book_stats.pop(uname, None)

    # POST /api/session hydrates persisted stats instead of resetting to 0
    sess_res = owner.post("/api/session", json={"username": uname, "preferred_language": "en-IN"})
    assert sess_res.status_code == 200
    assert sess_res.json()["verified_sessions"] == 1
    assert sess_res.json()["books_read"] == 1

    # Clear again and run a second recall session; verified_sessions must accumulate to 2
    store.users.pop(uname, None)
    store.reader_book_stats.pop(uname, None)

    gen2 = owner.post("/api/recall/generate", json={"book_id": "meditations", "num_questions": 2}).json()
    ans2 = [
        {
            "question_id": q["question_id"],
            "answer": " ".join(q.get("expected_keywords") or ["virtue", "mind", "gratitude"])
            + " Self-control and virtue keep the ruling mind calm.",
        }
        for q in gen2["questions"]
    ]
    sub2 = owner.post("/api/recall/submit", json={"session_id": gen2["session_id"], "answers": ans2})
    assert sub2.status_code == 200
    assert sub2.json()["verified"] is True
    assert sub2.json()["updated_profile"]["verified_sessions"] == 2

    # Clear memory again and verify room leaderboard & /api/progress reflect DB history
    store.users.pop(uname, None)
    store.reader_book_stats.pop(uname, None)

    lb_res = owner.get(f"/api/rooms/{room_id}/leaderboard")
    assert lb_res.status_code == 200
    lb_entries = lb_res.json()["entries"]
    assert lb_entries[0]["username"] == uname
    assert lb_entries[0]["score"] > 0
    assert lb_entries[0]["verified_sessions"] == 2

    prog_res = owner.get("/api/progress")
    assert prog_res.status_code == 200
    items = {it["book_id"]: it for it in prog_res.json()["items"]}
    assert "meditations" in items
    assert items["meditations"]["verified_sessions"] == 2
    assert items["meditations"]["book_score"] > 0


def test_rooms_book_validation_and_rejected_membership_exclusion() -> None:
    owner = TestClient(app)
    rejected_user = TestClient(app)

    _register_user(owner)
    _, rej_info = _register_user(rejected_user)
    rej_id = rej_info["id"]

    # Invalid book_id fails with 404
    bad_room = owner.post("/api/rooms", json={"name": "Bad Book Room", "book_id": "does-not-exist"})
    assert bad_room.status_code == 404

    # Valid book_id is preserved in create & list responses
    good_room = owner.post("/api/rooms", json={"name": "Meditations Guild", "book_id": "meditations"})
    assert good_room.status_code == 200
    room_data = good_room.json()
    assert room_data["book_id"] == "meditations"
    room_id = room_data["id"]
    invite_code = room_data["invite_code"]

    # Rejected user requests join, then owner rejects
    req = rejected_user.post(f"/api/rooms/invite/{invite_code}/request")
    assert req.status_code == 200
    assert req.json()["status"] == "pending"

    rej_list_before = rejected_user.get("/api/rooms").json()
    assert any(r["id"] == room_id for r in rej_list_before)

    resp = owner.post(f"/api/rooms/{room_id}/members/{rej_id}/respond", json={"action": "reject"})
    assert resp.status_code == 200
    assert resp.json()["status"] == "rejected"

    # Rejected membership must be excluded from GET /api/rooms
    rej_list_after = rejected_user.get("/api/rooms").json()
    assert all(r["id"] != room_id for r in rej_list_after)
