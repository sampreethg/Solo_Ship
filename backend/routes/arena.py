from __future__ import annotations

import re
import uuid
from typing import List

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from backend.models import (
    BookIngestTextRequest,
    BookRecord,
    LeaderboardEntry,
    LeaderboardResponse,
    NarrateRequest,
    NarrateResponse,
    RecallGenerateRequest,
    RecallSession,
    RecallSubmitRequest,
    RecallSubmitResponse,
    SessionCreateRequest,
    SupportedLanguage,
    UserProfile,
)
from backend.services.audio_narrator import narrate_section
from backend.services.document_ai import extract_sections_from_pdf, extract_sections_from_text
from backend.services.llm_recall import generate_recall_questions, grade_recall_answers
from backend.db.database import get_conn
from backend.services.scoring import ReaderBookStats, overall_leaderboard, per_book_score
from backend.store import store

router = APIRouter(prefix="/api", tags=["arena"])


def _slugify(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return f"{slug[:24]}-{uuid.uuid4().hex[:6]}" if slug else f"book-{uuid.uuid4().hex[:8]}"


@router.post("/session", response_model=UserProfile)
async def create_or_join_session(payload: SessionCreateRequest) -> UserProfile:
    """Create or resume an anonymous username-only reader session."""
    return store.get_or_create_user(payload.username, payload.preferred_language)


@router.get("/books", response_model=List[BookRecord])
async def list_books(include_text: bool = True) -> List[BookRecord]:
    """List available public-domain and ingested books.

    Pass include_text=false for fast mobile catalog loading (~2KB payload)
    and fetch individual sections via GET /api/books/{book_id}/sections/{section_id}.
    """
    books = list(store.books.values())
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
async def get_book_section(book_id: str, section_id: str) -> dict[str, object]:
    """Fetch a single section's text on demand (fast on mobile + anti-bulk-download)."""
    book = store.books.get(book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    section = next((s for s in book.sections if s.section_id == section_id), None)
    if not section:
        raise HTTPException(status_code=404, detail="Section not found.")
    return section.model_dump()


@router.post("/books/ingest", response_model=BookRecord)
async def ingest_book_text(payload: BookIngestTextRequest) -> BookRecord:
    """Ingest a text excerpt and split it into recallable chapters/sections."""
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
        is_public_domain=True,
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
) -> BookRecord:
    """Ingest an uploaded PDF using Document AI (with local pypdf fallback)."""
    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    book_id = _slugify(title)
    sections, detected_pages = await extract_sections_from_pdf(
        pdf_bytes=pdf_bytes,
        filename=file.filename or "chapter.pdf",
        page_count_hint=page_count if page_count > 0 else None,
        book_id=book_id,
    )
    record = BookRecord(
        book_id=book_id,
        title=title.strip(),
        author=author.strip() or "Public Domain",
        page_count=detected_pages,
        source_language=source_language,
        is_public_domain=True,
        sections=sections,
    )
    store.books[book_id] = record
    return record


@router.post("/recall/generate", response_model=RecallSession)
async def recall_generate(payload: RecallGenerateRequest) -> RecallSession:
    """Generate grounded active-recall questions for a book section."""
    store.get_or_create_user(payload.username, payload.target_language)
    book = store.books.get(payload.book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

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
    )
    session = RecallSession(
        session_id=f"rs-{uuid.uuid4().hex[:10]}",
        username=payload.username.strip(),
        book_id=book.book_id,
        target_language=payload.target_language,
        questions=questions,
    )
    store.sessions[session.session_id] = session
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

            b_row = conn.execute("SELECT id FROM books WHERE id = ?", (book.book_id,)).fetchone()
            if not b_row:
                conn.execute(
                    """
                    INSERT INTO books (id, title, author, license_tag, total_pages, total_chapters, scale_factor)
                    VALUES (?, ?, ?, 'public_domain', ?, ?, 1.0)
                    """,
                    (book.book_id, book.title, book.author, book.page_count, max(1, len(book.sections))),
                )

            existing = conn.execute(
                "SELECT id FROM user_book_progress WHERE user_id = ? AND book_id = ?",
                (user_id, book.book_id),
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
                        book.book_id,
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
    except Exception:
        # Keep recall submission resilient if DB is temporarily unreachable
        pass


def _load_leaderboard_stats_from_db() -> dict[str, dict[str, ReaderBookStats]]:
    """Single source of truth for both Per-Book and Overall leaderboards."""
    merged: dict[str, dict[str, ReaderBookStats]] = {
        uname: dict(bmap) for uname, bmap in store.reader_book_stats.items()
    }
    try:
        with get_conn() as conn:
            rows = conn.execute(
                """
                SELECT u.username, u.streak_days, p.book_id, p.test_mark, p.tests_taken, b.total_pages
                FROM user_book_progress p
                JOIN users u ON u.id = p.user_id
                LEFT JOIN books b ON b.id = p.book_id
                """
            ).fetchall()
        for r in rows:
            uname = str(r["username"])
            bid = str(r["book_id"])
            pages = int(r["total_pages"] or (store.books[bid].page_count if bid in store.books else 120))
            merged.setdefault(uname, {})[bid] = ReaderBookStats(
                username=uname,
                book_id=bid,
                page_count=pages,
                recall_accuracy=float(r["test_mark"] or 0.0) / 100.0,
                verified_sessions=int(r["tests_taken"] or 0),
                streak_days=int(r["streak_days"] or 1),
                prism_confidence=0.88,
            )
    except Exception:
        pass
    return merged


@router.post("/recall/submit", response_model=RecallSubmitResponse)
async def recall_submit(payload: RecallSubmitRequest) -> RecallSubmitResponse:
    """Grade submitted answers, update reader stats, and return calibrated feedback."""
    session = store.sessions.get(payload.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Recall session not found.")
    if session.username != payload.username.strip():
        raise HTTPException(status_code=403, detail="Session does not belong to this username.")

    book = store.books.get(session.book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    grades, avg_accuracy, avg_conf = await grade_recall_answers(
        book=book,
        questions=session.questions,
        answers=payload.answers,
    )
    verified = avg_accuracy >= 0.55 and avg_conf >= 0.65
    session.submitted = True
    session.prism_confidence = avg_conf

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


@router.get("/leaderboards/book/{book_id}", response_model=LeaderboardResponse)
async def get_book_leaderboard(book_id: str) -> LeaderboardResponse:
    """Return the ranked leaderboard for a single book (DB-backed single source of truth)."""
    book = store.books.get(book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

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
async def get_overall_leaderboard() -> LeaderboardResponse:
    """Return the overall weighted leaderboard across all books (DB-backed single source of truth)."""
    all_stats = _load_leaderboard_stats_from_db()
    stats_by_reader = {
        username: list(books_map.values())
        for username, books_map in all_stats.items()
    }
    raw_rows = overall_leaderboard(stats_by_reader)
    entries = [LeaderboardEntry(**row) for row in raw_rows]
    return LeaderboardResponse(
        scope="overall",
        entries=entries,
        podium=entries[:3],
        total_readers=len(entries),
    )


@router.post("/narrate", response_model=NarrateResponse)
async def narrate_book_section(payload: NarrateRequest) -> NarrateResponse:
    """Lazily translate and narrate a single book section with caching."""
    book = store.books.get(payload.book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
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
) -> dict[str, object]:
    """Transcribe a spoken recall answer (Saaras V4) and translate to English (Mayura / Sarvam-Translate)."""
    from backend.services.voice_recall import transcribe_and_translate_audio

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio is empty.")

    return await transcribe_and_translate_audio(
        audio_bytes=audio_bytes,
        filename=file.filename or "recall.webm",
        content_type=file.content_type or "audio/webm",
        language_code=language_code,
    )
