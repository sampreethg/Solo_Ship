from __future__ import annotations

import logging
import re
import time
import uuid
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from backend.db.database import USE_POSTGRES, get_conn
from backend.models import (
    BookIngestTextRequest,
    BookProgressItem,
    BookRecord,
    LeaderboardEntry,
    LeaderboardResponse,
    NarrateRequest,
    NarrateResponse,
    ProgressResponse,
    RecallGenerateRequest,
    RecallSession,
    RecallSubmitRequest,
    RecallSubmitResponse,
    SessionCreateRequest,
    SupportedLanguage,
    UserProfile,
    WordDefineRequest,
    WordDefineResponse,
)
from backend.routes.auth import AuthUser, get_current_user, get_optional_user
from backend.services.audio_narrator import narrate_section
from backend.services.document_ai import extract_sections_from_pdf, extract_sections_from_text
from backend.services.llm_recall import generate_recall_questions, grade_recall_answers
from backend.services.scoring import ReaderBookStats, overall_leaderboard, per_book_score
from backend.store import store

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["arena"])

_MAX_PDF_BYTES = 10 * 1024 * 1024  # 10 MB
_MAX_AUDIO_BYTES = 10 * 1024 * 1024  # 10 MB
_MAX_INGESTED_BOOKS_PER_USER = 20
_MAX_TOTAL_INGESTED_BOOKS = 200

_ALLOWED_AUDIO_EXTS = frozenset({".webm", ".wav", ".mp3", ".ogg", ".m4a", ".mp4", ".aac", ".flac", ".opus"})
_ALLOWED_AUDIO_MIMES = frozenset({"video/webm", "application/ogg"})


def _slugify(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return f"{slug[:24]}-{uuid.uuid4().hex[:6]}" if slug else f"book-{uuid.uuid4().hex[:8]}"


def _assert_book_access(book: BookRecord, current_user: Optional[AuthUser]) -> None:
    if book.owner_username is None:
        return
    if current_user is None:
        raise HTTPException(status_code=401, detail="Authentication required for this book.")
    if book.owner_username != current_user.username:
        raise HTTPException(status_code=403, detail="You do not have access to this book.")


def _check_ingest_quota(username: str) -> None:
    user_books = sum(1 for b in store.books.values() if b.owner_username == username)
    if user_books >= _MAX_INGESTED_BOOKS_PER_USER:
        raise HTTPException(
            status_code=400,
            detail=f"Ingested book limit ({_MAX_INGESTED_BOOKS_PER_USER}) reached for this account.",
        )
    total_ingested = sum(1 for b in store.books.values() if b.owner_username is not None)
    if total_ingested >= _MAX_TOTAL_INGESTED_BOOKS:
        raise HTTPException(
            status_code=429,
            detail="Server book ingestion capacity temporarily reached.",
        )


def _db_book_id(book: BookRecord) -> str:
    """Return a Postgres-compatible UUID when USE_POSTGRES is enabled, or slug on SQLite."""
    if not USE_POSTGRES:
        return book.book_id
    try:
        return str(uuid.UUID(book.book_id))
    except ValueError:
        return str(uuid.uuid5(uuid.NAMESPACE_URL, f"soloship:{book.book_id}"))


@router.post("/session", response_model=UserProfile)
async def create_or_join_session(
    payload: SessionCreateRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> UserProfile:
    """Resume or update the authenticated reader's session profile."""
    if payload.username.strip().lower() != current_user.username.lower():
        raise HTTPException(status_code=403, detail="Cannot create or modify another user's session.")
    store.ensure_user_hydrated(current_user.username)
    return store.get_or_create_user(current_user.username, payload.preferred_language)


@router.get("/books", response_model=List[BookRecord])
async def list_books(
    include_text: bool = True,
    current_user: Optional[AuthUser] = Depends(get_optional_user),
) -> List[BookRecord]:
    """List public-domain classics and the authenticated user's own ingested books."""
    books = [
        b
        for b in store.books.values()
        if b.owner_username is None
        or (current_user is not None and b.owner_username == current_user.username)
    ]
    if include_text:
        return books
    return [
        b.model_copy(
            update={
                "sections": [s.model_copy(update={"text": ""}) for s in b.sections]
            }
        )
        for b in books
    ]


@router.get("/books/{book_id}/sections/{section_id}")
async def get_book_section(
    book_id: str,
    section_id: str,
    current_user: Optional[AuthUser] = Depends(get_optional_user),
) -> dict[str, object]:
    """Fetch a single section's text on demand (fast on mobile + anti-bulk-download)."""
    book = store.books.get(book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    _assert_book_access(book, current_user)
    section = next((s for s in book.sections if s.section_id == section_id), None)
    if not section:
        raise HTTPException(status_code=404, detail="Section not found.")
    return section.model_dump()


@router.post("/books/ingest", response_model=BookRecord)
async def ingest_book_text(
    payload: BookIngestTextRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> BookRecord:
    """Ingest a text excerpt scoped to the authenticated user."""
    _check_ingest_quota(current_user.username)
    book_id = _slugify(payload.title)
    sections = extract_sections_from_text(payload.content, payload.page_count, book_id)
    if not sections:
        raise HTTPException(status_code=400, detail="Could not extract sections from provided text.")

    record = BookRecord(
        book_id=book_id,
        title=payload.title.strip(),
        author=payload.author.strip() or "Public Domain",
        page_count=payload.page_count,
        source_language=payload.source_language,
        is_public_domain=False,
        owner_username=current_user.username,
        sections=sections,
    )
    store.books[book_id] = record
    return record


@router.post("/books/ingest/pdf", response_model=BookRecord)
async def ingest_book_pdf(
    title: str = Form(...),
    author: str = Form("Public Domain"),
    page_count: int = Form(0),
    source_language: SupportedLanguage = Form("en-IN"),
    file: UploadFile = File(...),
    current_user: AuthUser = Depends(get_current_user),
) -> BookRecord:
    """Ingest an uploaded PDF (max 10 MB) scoped to the authenticated user."""
    _check_ingest_quota(current_user.username)

    filename = file.filename or "chapter.pdf"
    content_type = (file.content_type or "").lower().split(";")[0].strip()
    if content_type and content_type not in ("application/pdf", "application/x-pdf", "application/octet-stream"):
        raise HTTPException(status_code=400, detail="Uploaded file must be a valid PDF.")
    if content_type == "application/octet-stream" and not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Uploaded file must have a .pdf extension.")

    pdf_bytes = await file.read(_MAX_PDF_BYTES + 1)
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(pdf_bytes) > _MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail="PDF file exceeds the 10 MB size limit.")
    if not pdf_bytes.lstrip().startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Invalid PDF file (missing %PDF- header).")

    book_id = _slugify(title)
    try:
        sections, detected_pages = await extract_sections_from_pdf(
            pdf_bytes=pdf_bytes,
            filename=filename,
            page_count_hint=page_count if page_count > 0 else None,
            book_id=book_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not sections:
        raise HTTPException(status_code=400, detail="Could not extract readable sections from PDF.")

    record = BookRecord(
        book_id=book_id,
        title=title.strip(),
        author=author.strip() or "Public Domain",
        page_count=detected_pages,
        source_language=source_language,
        is_public_domain=False,
        owner_username=current_user.username,
        sections=sections,
    )
    store.books[book_id] = record
    return record


@router.post("/recall/generate", response_model=RecallSession)
async def recall_generate(
    payload: RecallGenerateRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> RecallSession:
    """Generate grounded active-recall questions for a book section."""
    if payload.username is not None and payload.username.strip() and payload.username.strip() != current_user.username:
        raise HTTPException(status_code=403, detail="Cannot generate recall for another user.")

    book = store.books.get(payload.book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    _assert_book_access(book, current_user)

    store.ensure_user_hydrated(current_user.username)
    store.get_or_create_user(current_user.username, payload.target_language)

    if payload.section_id:
        section = next((s for s in book.sections if s.section_id == payload.section_id), None)
        if not section:
            raise HTTPException(status_code=404, detail="Section not found.")
    else:
        section = book.sections[0]

    questions = await generate_recall_questions(
        book=book,
        section=section,
        target_language=payload.target_language,
        num_questions=payload.num_questions,
        difficulty=payload.difficulty,
    )
    session = RecallSession(
        session_id=f"rs-{uuid.uuid4().hex[:10]}",
        username=current_user.username,
        book_id=book.book_id,
        target_language=payload.target_language,
        questions=questions,
    )
    store.add_session(session)
    return session


def _persist_book_progress(
    username: str,
    book: BookRecord,
    b_stats: ReaderBookStats,
    b_score: float,
) -> None:
    """Persist per-book score and recompute overall snapshot in Postgres/SQLite."""
    try:
        with get_conn() as conn:
            u_row = conn.execute(
                "SELECT id FROM users WHERE lower(username) = lower(?)",
                (username,),
            ).fetchone()
            if not u_row:
                return
            user_id = str(u_row["id"])

            db_bid = _db_book_id(book)
            b_row = conn.execute("SELECT id FROM books WHERE id = ?", (db_bid,)).fetchone()
            if not b_row and USE_POSTGRES:
                b_row = conn.execute(
                    "SELECT id FROM books WHERE lower(title) = lower(?)",
                    (book.title,),
                ).fetchone()
            if b_row:
                db_bid = str(b_row["id"])
            else:
                conn.execute(
                    """
                    INSERT INTO books (id, title, author, license_tag, total_pages, total_chapters, scale_factor)
                    VALUES (?, ?, ?, ?, ?, ?, 1.0)
                    """,
                    (
                        db_bid,
                        book.title,
                        book.author,
                        "public_domain" if book.is_public_domain else "user_upload",
                        book.page_count,
                        max(1, len(book.sections)),
                    ),
                )

            existing = conn.execute(
                "SELECT id FROM user_book_progress WHERE user_id = ? AND book_id = ?",
                (user_id, db_bid),
            ).fetchone()
            acc_pct = round(b_stats.recall_accuracy * 100.0, 2)
            if existing:
                conn.execute(
                    """
                    UPDATE user_book_progress
                    SET test_mark = ?, tests_taken = ?, book_score = ?, weighted_score = ?
                    WHERE id = ?
                    """,
                    (acc_pct, b_stats.verified_sessions, b_score, b_score, str(existing["id"])),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO user_book_progress
                        (id, user_id, book_id, pages_read, chapters_done, test_mark, tests_taken, book_score, weighted_score)
                    VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        user_id,
                        db_bid,
                        book.page_count,
                        acc_pct,
                        b_stats.verified_sessions,
                        b_score,
                        b_score,
                    ),
                )

            # Recompute user_overall_stats from all books for this user
            all_rows = conn.execute(
                """
                SELECT p.book_id, p.pages_read, p.test_mark, p.tests_taken, p.book_score
                FROM user_book_progress p
                WHERE p.user_id = ?
                """,
                (user_id,),
            ).fetchall()
            if all_rows:
                books_count = len(all_rows)
                total_pages = sum(int(r["pages_read"] or 0) for r in all_rows)
                avg_mark = round(sum(float(r["test_mark"] or 0.0) for r in all_rows) / books_count, 2)
                sorted_scores = sorted((float(r["book_score"] or 0.0) for r in all_rows), reverse=True)
                overall_val = round(sum(s * (0.82 ** idx) for idx, s in enumerate(sorted_scores)), 2)
                o_exists = conn.execute(
                    "SELECT user_id FROM user_overall_stats WHERE user_id = ?",
                    (user_id,),
                ).fetchone()
                if o_exists:
                    conn.execute(
                        """
                        UPDATE user_overall_stats
                        SET books_completed = ?, total_pages_read = ?, avg_test_mark = ?, overall_score = ?
                        WHERE user_id = ?
                        """,
                        (books_count, total_pages, avg_mark, overall_val, user_id),
                    )
                else:
                    conn.execute(
                        """
                        INSERT INTO user_overall_stats
                            (user_id, books_completed, total_pages_read, avg_test_mark, overall_score)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (user_id, books_count, total_pages, avg_mark, overall_val),
                    )
            conn.commit()
    except Exception as exc:
        # Keep recall submission resilient if DB is temporarily unreachable
        logger.warning("Failed to persist book progress for %s: %s", username, exc)


_LB_CACHE_TTL_SEC = 15.0
_lb_cache_ts: float = 0.0
_lb_cache_stats: dict[str, dict[str, ReaderBookStats]] = {}
_lb_cache_users: dict[str, int] = {}


def invalidate_leaderboard_cache() -> None:
    global _lb_cache_ts
    _lb_cache_ts = 0.0


def _load_leaderboard_snapshot(
    force_refresh: bool = False,
) -> tuple[dict[str, dict[str, ReaderBookStats]], dict[str, int]]:
    """Single-connection DB snapshot for Per-Book, Overall, and Room leaderboards."""
    global _lb_cache_ts, _lb_cache_stats, _lb_cache_users

    now = time.monotonic()
    use_cached_db = not force_refresh and _lb_cache_ts > 0 and (now - _lb_cache_ts) < _LB_CACHE_TTL_SEC

    if use_cached_db:
        merged: dict[str, dict[str, ReaderBookStats]] = {
            uname: dict(bmap) for uname, bmap in _lb_cache_stats.items()
        }
        all_users = dict(_lb_cache_users)
    else:
        db_stats: dict[str, dict[str, ReaderBookStats]] = {}
        all_users = {}
        try:
            with get_conn() as conn:
                rows = conn.execute(
                    """
                    SELECT u.username, u.streak_days, p.book_id, p.test_mark, p.tests_taken, b.title, b.total_pages
                    FROM user_book_progress p
                    JOIN users u ON u.id = p.user_id
                    LEFT JOIN books b ON b.id = p.book_id
                    """
                ).fetchall()
                u_rows = conn.execute("SELECT username, streak_days FROM users").fetchall()
            for r in rows:
                uname = str(r["username"])
                bid = store.resolve_book_slug(str(r["book_id"]), r["title"])
                pages = int(r["total_pages"] or (store.books[bid].page_count if bid in store.books else 120))
                db_stats.setdefault(uname, {})[bid] = ReaderBookStats(
                    username=uname,
                    book_id=bid,
                    page_count=pages,
                    recall_accuracy=float(r["test_mark"] or 0.0) / 100.0,
                    verified_sessions=int(r["tests_taken"] or 0),
                    streak_days=max(1, int(r["streak_days"] or 1)),
                    prism_confidence=0.88,
                )
            for r in u_rows:
                all_users[str(r["username"])] = max(1, int(r["streak_days"] or 1))
            _lb_cache_stats = db_stats
            _lb_cache_users = all_users
            _lb_cache_ts = now
        except Exception as exc:
            logger.warning("Failed to load leaderboard stats from DB: %s", exc)
        merged = {uname: dict(bmap) for uname, bmap in db_stats.items()}

    # Overlay freshest in-memory stats for active sessions (no extra DB round-trips)
    for uname, bmap in store.reader_book_stats.items():
        if bmap:
            merged.setdefault(uname, {}).update(bmap)
    for uname, uprofile in store.users.items():
        all_users[uname] = max(1, int(uprofile.streak_days or 1))
    return merged, all_users


def _load_leaderboard_stats_from_db() -> dict[str, dict[str, ReaderBookStats]]:
    """Single source of truth for both Per-Book and Overall leaderboards."""
    merged, _ = _load_leaderboard_snapshot()
    return merged


@router.post("/recall/submit", response_model=RecallSubmitResponse)
async def recall_submit(
    payload: RecallSubmitRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> RecallSubmitResponse:
    """Grade submitted answers, update reader stats, and return calibrated feedback."""
    if payload.username is not None and payload.username.strip() and payload.username.strip() != current_user.username:
        raise HTTPException(status_code=403, detail="Cannot submit recall for another user.")

    session = store.sessions.get(payload.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Recall session not found.")
    if session.username != current_user.username:
        raise HTTPException(status_code=403, detail="Session does not belong to this user.")
    if session.submitted:
        raise HTTPException(status_code=409, detail="Recall session already submitted.")

    if not payload.answers:
        raise HTTPException(status_code=422, detail="At least one answer is required.")

    valid_qids = {q.question_id for q in session.questions}
    seen_qids: set[str] = set()
    for item in payload.answers:
        if item.question_id in seen_qids:
            raise HTTPException(status_code=400, detail="Duplicate question_id in answers.")
        if item.question_id not in valid_qids:
            raise HTTPException(status_code=400, detail="Invalid question_id for this recall session.")
        seen_qids.add(item.question_id)

    book = store.books.get(session.book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    _assert_book_access(book, current_user)

    grades, avg_accuracy, avg_conf = await grade_recall_answers(
        book=book,
        questions=session.questions,
        answers=payload.answers,
    )
    verified = avg_accuracy >= 0.55 and avg_conf >= 0.65
    session.submitted = True
    session.prism_confidence = avg_conf

    store.ensure_user_hydrated(session.username)
    updated_profile = store.update_reader_book_result(
        username=session.username,
        book=book,
        session_accuracy=avg_accuracy,
        verified=verified,
        prism_confidence=avg_conf,
    )
    b_stats = store.reader_book_stats[session.username][book.book_id]
    b_score = per_book_score(b_stats)
    _persist_book_progress(session.username, book, b_stats, b_score)
    invalidate_leaderboard_cache()

    return RecallSubmitResponse(
        session_id=session.session_id,
        username=session.username,
        book_id=book.book_id,
        session_accuracy=round(avg_accuracy * 100.0, 1),
        verified=verified,
        prism_calibrated_confidence=round(avg_conf, 2),
        grades=grades,
        updated_profile=updated_profile,
        book_score=b_score,
    )


@router.get("/progress", response_model=ProgressResponse)
async def get_my_progress(
    current_user: AuthUser = Depends(get_current_user),
) -> ProgressResponse:
    """Return per-book recall progress merged from DB user_book_progress and store."""
    store.ensure_user_hydrated(current_user.username)
    merged: dict[str, BookProgressItem] = {}

    try:
        with get_conn() as conn:
            rows = conn.execute(
                """
                SELECT p.book_id, p.test_mark, p.tests_taken, p.book_score, b.title
                FROM user_book_progress p
                LEFT JOIN books b ON b.id = p.book_id
                WHERE p.user_id = ?
                """,
                (current_user.id,),
            ).fetchall()
        for r in rows:
            bid = store.resolve_book_slug(str(r["book_id"]), r["title"])
            merged[bid] = BookProgressItem(
                book_id=bid,
                recall_accuracy=round(float(r["test_mark"] or 0.0), 1),
                verified_sessions=int(r["tests_taken"] or 0),
                book_score=round(float(r["book_score"] or 0.0), 2),
            )
    except Exception as exc:
        logger.warning("Failed to load progress from DB for %s: %s", current_user.username, exc)

    user_stats = store.reader_book_stats.get(current_user.username, {})
    for bid, stats in user_stats.items():
        merged[bid] = BookProgressItem(
            book_id=bid,
            recall_accuracy=round(stats.recall_accuracy * 100.0, 1),
            verified_sessions=stats.verified_sessions,
            book_score=per_book_score(stats),
        )

    return ProgressResponse(items=list(merged.values()))


@router.get("/leaderboards/book/{book_id}", response_model=LeaderboardResponse)
async def get_book_leaderboard(
    book_id: str,
    current_user: AuthUser = Depends(get_current_user),
) -> LeaderboardResponse:
    """Return the ranked leaderboard for a single book (DB-backed single source of truth)."""
    book = store.books.get(book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    _assert_book_access(book, current_user)

    all_stats = _load_leaderboard_stats_from_db()
    raw_rows = []
    for username, books_map in all_stats.items():
        stats = books_map.get(book_id)
        if not stats:
            continue
        raw_rows.append(
            {
                "username": username,
                "score": per_book_score(stats),
                "recall_accuracy": round(stats.recall_accuracy * 100.0, 1),
                "books_read": len(books_map),
                "streak_days": stats.streak_days,
                "verified_sessions": stats.verified_sessions,
                "book_id": book_id,
                "page_count": stats.page_count,
            }
        )

    raw_rows.sort(
        key=lambda r: (
            -float(r["score"]),
            -float(r["recall_accuracy"]),
            -int(r["verified_sessions"]),
            str(r["username"]).lower(),
        )
    )
    entries = [
        LeaderboardEntry(rank=idx, **row)
        for idx, row in enumerate(raw_rows, start=1)
    ]
    return LeaderboardResponse(
        scope="book",
        book_id=book.book_id,
        book_title=book.title,
        entries=entries,
        podium=entries[:3],
        total_readers=len(entries),
    )


@router.get("/leaderboards/overall", response_model=LeaderboardResponse)
async def get_overall_leaderboard(
    current_user: AuthUser = Depends(get_current_user),
) -> LeaderboardResponse:
    """Return the overall weighted leaderboard across all books and registered users."""
    all_stats, all_users = _load_leaderboard_snapshot()
    stats_by_reader = {
        username: list(books_map.values())
        for username, books_map in all_stats.items()
    }
    raw_rows = overall_leaderboard(stats_by_reader)

    # Ensure every registered/logged-in user appears on the overall leaderboard
    # even before completing their first recall check.
    seen_lower = {str(r["username"]).lower() for r in raw_rows}
    all_users.setdefault(current_user.username, max(1, int(current_user.streak_days or 1)))

    for uname, streak in all_users.items():
        if uname.lower() in seen_lower:
            continue
        raw_rows.append(
            {
                "username": uname,
                "score": 0.0,
                "recall_accuracy": 0.0,
                "books_read": 0,
                "streak_days": streak,
                "verified_sessions": 0,
                "rank": 0,
            }
        )
        seen_lower.add(uname.lower())

    raw_rows.sort(
        key=lambda r: (
            -float(r["score"]),
            -float(r["recall_accuracy"]),
            -int(r["verified_sessions"]),
            str(r["username"]).lower(),
        )
    )
    entries = [
        LeaderboardEntry(**{**row, "rank": idx})
        for idx, row in enumerate(raw_rows, start=1)
    ]
    return LeaderboardResponse(
        scope="overall",
        entries=entries,
        podium=entries[:3],
        total_readers=len(entries),
    )


@router.post("/narrate", response_model=NarrateResponse)
async def narrate_book_section(
    payload: NarrateRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> NarrateResponse:
    """Lazily translate and narrate a single book section with caching."""
    book = store.books.get(payload.book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    _assert_book_access(book, current_user)
    section = next((s for s in book.sections if s.section_id == payload.section_id), None)
    if not section:
        raise HTTPException(status_code=404, detail="Section not found.")

    return await narrate_section(
        book_id=book.book_id,
        section=section,
        source_language=book.source_language,
        target_language=payload.target_language,
        speaker=payload.speaker,
    )


@router.post("/recall/transcribe")
async def recall_transcribe(
    file: UploadFile = File(...),
    language_code: str = Form("unknown"),
    current_user: AuthUser = Depends(get_current_user),
) -> dict[str, object]:
    """Transcribe a spoken recall answer (Saaras V4) and translate to English (Mayura / Sarvam-Translate)."""
    from backend.services.voice_recall import transcribe_and_translate_audio

    filename = file.filename or "recall.webm"
    ext = Path(filename).suffix.lower()
    content_type = (file.content_type or "").lower().split(";")[0].strip()

    is_audio_mime = content_type.startswith("audio/") or content_type in _ALLOWED_AUDIO_MIMES
    is_valid_ext = ext in _ALLOWED_AUDIO_EXTS
    if content_type and not is_audio_mime and not (content_type == "application/octet-stream" and is_valid_ext):
        raise HTTPException(status_code=400, detail="Unsupported audio MIME type.")
    if not content_type and not is_valid_ext:
        raise HTTPException(status_code=400, detail="Unsupported audio file format.")

    audio_bytes = await file.read(_MAX_AUDIO_BYTES + 1)
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio is empty.")
    if len(audio_bytes) > _MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio upload exceeds the 10 MB size limit.")

    return await transcribe_and_translate_audio(
        audio_bytes=audio_bytes,
        filename=filename,
        content_type=content_type or "audio/webm",
        language_code=language_code,
    )


@router.post("/dictionary/define", response_model=WordDefineResponse)
async def dictionary_define(
    payload: WordDefineRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> WordDefineResponse:
    """Return a concise, context-aware word meaning (Sarvam 105B with dictionary fallback)."""
    from backend.services.dictionary import define_word

    return await define_word(
        raw_word=payload.word,
        context=payload.context,
        target_language=payload.target_language,
    )
