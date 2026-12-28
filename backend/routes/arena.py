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
from backend.services.scoring import overall_leaderboard, per_book_score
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
    """Return the ranked leaderboard for a single book."""
    book = store.books.get(book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    raw_rows = []
    for username, books_map in store.reader_book_stats.items():
        stats = books_map.get(book_id)
        if not stats:
            continue
        profile = store.users.get(username)
        raw_rows.append(
            {
                "username": username,
                "score": per_book_score(stats),
                "recall_accuracy": round(stats.recall_accuracy * 100.0, 1),
                "books_read": profile.books_read if profile else len(books_map),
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
    """Return the overall weighted leaderboard across all books."""
    stats_by_reader = {
        username: list(books_map.values())
        for username, books_map in store.reader_book_stats.items()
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
