"""Seed downloaded public-domain books from backend/books/ into the database."""

from __future__ import annotations

import re
import uuid
from pathlib import Path
from typing import List, Tuple

from backend.db.database import get_conn, init_db
from backend.services.scoring import book_scale_factor

BOOKS_DIR = Path(__file__).resolve().parent.parent / "books"

CATALOG: List[Tuple[str, str, str, str]] = [
    ("meditations", "Meditations", "Marcus Aurelius", "meditations.txt"),
    ("the-art-of-war", "The Art of War", "Sun Tzu", "the_art_of_war.txt"),
    ("the-prince", "The Prince", "Niccolò Machiavelli", "the_prince.txt"),
    ("siddhartha", "Siddhartha", "Hermann Hesse", "siddhartha.txt"),
    ("as-a-man-thinketh", "As a Man Thinketh", "James Allen", "as_a_man_thinketh.txt"),
]

_CHARS_PER_PAGE = 1800
_SECTION_TARGET_CHARS = 1500
_MAX_SECTIONS_PER_BOOK = 24


def _strip_gutenberg(text: str) -> str:
    start_match = re.search(r"\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", text, re.I)
    end_match = re.search(r"\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", text, re.I)
    start = start_match.end() if start_match else 0
    end = end_match.start() if end_match else len(text)
    return text[start:end].strip()


def _chunk_sections(body: str) -> List[str]:
    paragraphs = [p.strip() for p in re.split(r"\r?\n\s*\r?\n", body) if len(p.strip()) > 40]
    sections: List[str] = []
    buf: List[str] = []
    buf_len = 0

    for p in paragraphs:
        clean_p = re.sub(r"\s+", " ", p)
        buf.append(clean_p)
        buf_len += len(clean_p)
        if buf_len >= _SECTION_TARGET_CHARS:
            sections.append("\n\n".join(buf))
            buf = []
            buf_len = 0
            if len(sections) >= _MAX_SECTIONS_PER_BOOK:
                break

    if buf and len(sections) < _MAX_SECTIONS_PER_BOOK:
        sections.append("\n\n".join(buf))
    return sections


def seed_all_books() -> int:
    init_db()
    inserted = 0

    with get_conn() as conn:
        for book_id, title, author, filename in CATALOG:
            path = BOOKS_DIR / filename
            if not path.exists():
                continue

            raw = path.read_text(encoding="utf-8", errors="ignore")
            body = _strip_gutenberg(raw)
            total_pages = max(12, len(body) // _CHARS_PER_PAGE)
            sections = _chunk_sections(body)
            total_chapters = max(1, len(sections))
            scale = book_scale_factor(total_pages)

            conn.execute(
                """
                INSERT OR REPLACE INTO books
                    (id, title, author, license_tag, total_pages, total_chapters, scale_factor)
                VALUES (?, ?, ?, 'public_domain', ?, ?, ?)
                """,
                (book_id, title, author, total_pages, total_chapters, scale),
            )
            conn.execute("DELETE FROM book_sections WHERE book_id = ?", (book_id,))

            pages_per_sec = max(1, total_pages // max(1, len(sections)))
            for idx, sec_text in enumerate(sections, start=1):
                p_start = (idx - 1) * pages_per_sec + 1
                p_end = min(total_pages, idx * pages_per_sec)
                conn.execute(
                    """
                    INSERT INTO book_sections
                        (id, book_id, chapter_num, section_idx, page_start, page_end, source_text)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        book_id,
                        idx,
                        1,
                        p_start,
                        max(p_start, p_end),
                        sec_text,
                    ),
                )
            inserted += 1
        conn.commit()

    return inserted


if __name__ == "__main__":
    count = seed_all_books()
    print(f"Seeded {count} books into database.")
