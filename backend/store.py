from __future__ import annotations

import logging
import re
from datetime import date, timedelta
from pathlib import Path
from typing import Dict, List, Optional

from backend.db.database import get_conn
from backend.models import (
    SUPPORTED_LANGUAGES,
    BookRecord,
    BookSection,
    RecallSession,
    SupportedLanguage,
    UserProfile,
)
from backend.services.scoring import ReaderBookStats

logger = logging.getLogger(__name__)

BOOKS_DIR = Path(__file__).resolve().parent / "books"

_CATALOG = [
    ("meditations", "Meditations", "Marcus Aurelius", "meditations.txt"),
    ("the-art-of-war", "The Art of War", "Sun Tzu", "the_art_of_war.txt"),
    ("the-prince", "The Prince", "Niccolò Machiavelli", "the_prince.txt"),
    ("siddhartha", "Siddhartha", "Hermann Hesse", "siddhartha.txt"),
    ("as-a-man-thinketh", "As a Man Thinketh", "James Allen", "as_a_man_thinketh.txt"),
]

_CHARS_PER_PAGE = 1800
_SECTION_TARGET_CHARS = 1500
_MAX_SECTIONS_PER_BOOK = 20


def _strip_gutenberg(text: str) -> str:
    start_match = re.search(
        r"\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", text, re.I
    )
    end_match = re.search(
        r"\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", text, re.I
    )
    start = start_match.end() if start_match else 0
    end = end_match.start() if end_match else len(text)
    return text[start:end].strip()


def _load_book_from_file(
    book_id: str, title: str, author: str, path: Path
) -> Optional[BookRecord]:
    if not path.exists():
        return None

    raw = path.read_text(encoding="utf-8", errors="ignore")
    body = _strip_gutenberg(raw)
    total_pages = max(12, len(body) // _CHARS_PER_PAGE)

    paragraphs = [
        re.sub(r"\s+", " ", p.strip())
        for p in re.split(r"\r?\n\s*\r?\n", body)
        if len(p.strip()) > 40
    ]

    chunks: List[str] = []
    buf: List[str] = []
    buf_len = 0
    for p in paragraphs:
        buf.append(p)
        buf_len += len(p)
        if buf_len >= _SECTION_TARGET_CHARS:
            chunks.append("\n\n".join(buf))
            buf = []
            buf_len = 0
            if len(chunks) >= _MAX_SECTIONS_PER_BOOK:
                break
    if buf and len(chunks) < _MAX_SECTIONS_PER_BOOK:
        chunks.append("\n\n".join(buf))

    if not chunks:
        return None

    pages_per_sec = max(1, total_pages // len(chunks))
    sections: List[BookSection] = []
    for idx, text_chunk in enumerate(chunks, start=1):
        p_start = (idx - 1) * pages_per_sec + 1
        p_end = min(total_pages, idx * pages_per_sec)
        sections.append(
            BookSection(
                section_id=f"{book_id}-{idx}",
                title=f"Section {idx}",
                page_start=p_start,
                page_end=max(p_start, p_end),
                text=text_chunk,
            )
        )

    return BookRecord(
        book_id=book_id,
        title=title,
        author=author,
        page_count=total_pages,
        source_language="en-IN",
        is_public_domain=True,
        sections=sections,
    )


_MAX_SESSIONS = 2000

_LANG_DB_TO_LOCALE: Dict[str, SupportedLanguage] = {
    "en": "en-IN",
    "en-in": "en-IN",
    "hi": "hi-IN",
    "hi-in": "hi-IN",
    "bn": "bn-IN",
    "bn-in": "bn-IN",
    "ta": "ta-IN",
    "ta-in": "ta-IN",
    "te": "te-IN",
    "te-in": "te-IN",
    "kn": "kn-IN",
    "kn-in": "kn-IN",
    "ml": "ml-IN",
    "ml-in": "ml-IN",
    "mr": "mr-IN",
    "mr-in": "mr-IN",
    "gu": "gu-IN",
    "gu-in": "gu-IN",
    "pa": "pa-IN",
    "pa-in": "pa-IN",
    "od": "od-IN",
    "od-in": "od-IN",
}


class ArenaStore:
    """Store backed by the real downloaded public-domain books in backend/books/."""

    def __init__(self) -> None:
        self.users: Dict[str, UserProfile] = {}
        self.books: Dict[str, BookRecord] = {}
        self.sessions: Dict[str, RecallSession] = {}
        # username -> book_id -> ReaderBookStats
        self.reader_book_stats: Dict[str, Dict[str, ReaderBookStats]] = {}
        self._load_books()

    def _load_books(self) -> None:
        for book_id, title, author, filename in _CATALOG:
            record = _load_book_from_file(book_id, title, author, BOOKS_DIR / filename)
            if record:
                self.books[book_id] = record

    def resolve_book_slug(self, db_book_id: str, title: Optional[str] = None) -> str:
        """Map a DB book ID (which may be a UUID on Postgres) back to its catalog slug when possible."""
        if db_book_id in self.books:
            return db_book_id
        if title:
            title_lower = title.strip().lower()
            for slug, book in self.books.items():
                if book.title.strip().lower() == title_lower:
                    return slug
        return db_book_id

    def add_session(self, session: RecallSession) -> None:
        """Store a recall session while keeping in-memory session count bounded."""
        if len(self.sessions) >= _MAX_SESSIONS:
            # Prefer evicting already-submitted sessions first, then oldest entries
            evicted = False
            for sid, sess in list(self.sessions.items()):
                if sess.submitted:
                    self.sessions.pop(sid, None)
                    evicted = True
                    break
            if not evicted and self.sessions:
                oldest_sid = next(iter(self.sessions))
                self.sessions.pop(oldest_sid, None)
        self.sessions[session.session_id] = session

    def ensure_user_hydrated(self, username: str) -> None:
        """Hydrate UserProfile and ReaderBookStats from DB on cold start/restart."""
        key = username.strip()
        if not key or (key in self.users and key in self.reader_book_stats):
            return

        try:
            with get_conn() as conn:
                u_row = conn.execute(
                    """
                    SELECT id, username, preferred_lang, streak_days, last_read_date, created_at
                    FROM users
                    WHERE lower(username) = lower(?)
                    """,
                    (key,),
                ).fetchone()
                if not u_row:
                    return

                user_id = str(u_row["id"])
                canonical_name = str(u_row["username"])
                raw_lang = str(u_row["preferred_lang"] or "en").strip().lower()
                pref_locale: SupportedLanguage = _LANG_DB_TO_LOCALE.get(raw_lang, "en-IN")
                streak = max(1, int(u_row["streak_days"] or 1))
                last_read = str(u_row["last_read_date"] or "")[:10]
                created_at = str(u_row["created_at"] or "")

                prog_rows = conn.execute(
                    """
                    SELECT p.book_id, p.test_mark, p.tests_taken, p.pages_read,
                           b.title, b.total_pages
                    FROM user_book_progress p
                    LEFT JOIN books b ON b.id = p.book_id
                    WHERE p.user_id = ?
                    """,
                    (user_id,),
                ).fetchall()

            user_books = self.reader_book_stats.setdefault(canonical_name, {})
            for r in prog_rows:
                slug = self.resolve_book_slug(str(r["book_id"]), r["title"])
                if slug in user_books:
                    continue
                book_obj = self.books.get(slug)
                pages = int(
                    r["total_pages"]
                    or r["pages_read"]
                    or (book_obj.page_count if book_obj else 120)
                )
                user_books[slug] = ReaderBookStats(
                    username=canonical_name,
                    book_id=slug,
                    page_count=pages,
                    recall_accuracy=max(0.0, min(1.0, float(r["test_mark"] or 0.0) / 100.0)),
                    verified_sessions=int(r["tests_taken"] or 0),
                    streak_days=streak,
                    prism_confidence=0.88,
                )

            all_stats = list(user_books.values())
            books_read = len(all_stats)
            verified_sessions = sum(s.verified_sessions for s in all_stats)
            recall_accuracy = (
                round((sum(s.recall_accuracy for s in all_stats) / max(1, books_read)) * 100.0, 1)
                if all_stats
                else 0.0
            )

            if canonical_name not in self.users:
                kwargs: dict[str, object] = {
                    "username": canonical_name,
                    "preferred_language": pref_locale,
                    "books_read": books_read,
                    "recall_accuracy": recall_accuracy,
                    "streak_days": streak,
                    "verified_sessions": verified_sessions,
                    "last_active_date": last_read,
                }
                if created_at:
                    kwargs["created_at"] = created_at
                self.users[canonical_name] = UserProfile(**kwargs)  # type: ignore[arg-type]
        except Exception as exc:
            logger.debug("Cold-start hydration skipped for %s: %s", key, exc)

    def _persist_streak_to_db(self, username: str, streak_days: int, last_active_date: str) -> None:
        """Persist updated streak_days, best_streak_days, and last_read_date to the DB."""
        try:
            with get_conn() as conn:
                row = conn.execute(
                    "SELECT id, best_streak_days FROM users WHERE lower(username) = lower(?)",
                    (username,),
                ).fetchone()
                if not row:
                    return
                new_best = max(int(row["best_streak_days"] or 1), int(streak_days))
                conn.execute(
                    """
                    UPDATE users
                    SET streak_days = ?, best_streak_days = ?, last_read_date = ?
                    WHERE id = ?
                    """,
                    (int(streak_days), new_best, last_active_date, str(row["id"])),
                )
                conn.commit()
        except Exception as exc:
            logger.warning("Failed to persist streak for %s: %s", username, exc)

    def get_or_create_user(self, username: str, preferred_language: Optional[str] = "en-IN") -> UserProfile:
        key = username.strip()
        self.ensure_user_hydrated(key)
        today = date.today()
        today_iso = today.isoformat()
        if key not in self.users:
            lang: SupportedLanguage = (
                preferred_language  # type: ignore[assignment]
                if preferred_language in SUPPORTED_LANGUAGES
                else "en-IN"
            )
            self.users[key] = UserProfile(
                username=key,
                preferred_language=lang,
                last_active_date=today_iso,
                streak_days=1,
            )
            self.reader_book_stats.setdefault(key, {})
            self._persist_streak_to_db(key, 1, today_iso)
            return self.users[key]

        user = self.users[key]
        prev_streak = user.streak_days
        prev_last_active = user.last_active_date or ""
        if preferred_language in SUPPORTED_LANGUAGES:
            user.preferred_language = preferred_language  # type: ignore[assignment]
        if prev_last_active:
            try:
                last_dt = date.fromisoformat(prev_last_active[:10])
                if last_dt == today - timedelta(days=1):
                    user.streak_days += 1
                elif last_dt < today - timedelta(days=1):
                    user.streak_days = 1
            except ValueError:
                pass
        user.last_active_date = today_iso
        if user.streak_days != prev_streak or prev_last_active != today_iso:
            self._persist_streak_to_db(key, user.streak_days, today_iso)
        return user

    def update_reader_book_result(
        self,
        username: str,
        book: BookRecord,
        session_accuracy: float,
        verified: bool,
        prism_confidence: float,
    ) -> UserProfile:
        self.ensure_user_hydrated(username)
        user = self.get_or_create_user(
            username,
            self.users.get(username, UserProfile(username=username)).preferred_language,
        )
        user_books = self.reader_book_stats.setdefault(username, {})
        existing: Optional[ReaderBookStats] = user_books.get(book.book_id)

        if existing:
            prev_n = max(1, existing.verified_sessions)
            new_verified = existing.verified_sessions + (1 if verified else 0)
            blended_acc = (existing.recall_accuracy * prev_n + session_accuracy) / (prev_n + 1)
            blended_conf = (existing.prism_confidence * prev_n + prism_confidence) / (prev_n + 1)
        else:
            new_verified = 1 if verified else 0
            blended_acc = session_accuracy
            blended_conf = prism_confidence

        user_books[book.book_id] = ReaderBookStats(
            username=username,
            book_id=book.book_id,
            page_count=book.page_count,
            recall_accuracy=round(blended_acc, 4),
            verified_sessions=new_verified,
            streak_days=user.streak_days,
            prism_confidence=round(blended_conf, 4),
        )

        all_stats = list(user_books.values())
        user.books_read = len(all_stats)
        user.verified_sessions = sum(s.verified_sessions for s in all_stats)
        user.recall_accuracy = round(
            (sum(s.recall_accuracy for s in all_stats) / max(1, len(all_stats))) * 100.0,
            1,
        )
        return user


store = ArenaStore()
