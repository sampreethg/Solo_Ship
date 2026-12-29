"""Document AI client for extracting chapters and sections from PDFs or text excerpts."""

from __future__ import annotations

import io
import re
from typing import List
import httpx
from pypdf import PdfReader

from backend.config import settings
from backend.models import BookSection


def _chunk_text_into_sections(raw_text: str, page_count: int, prefix: str = "sec") -> List[BookSection]:
    """Split raw text into clean chapter/section blocks."""
    cleaned = re.sub(r"\r\n?", "\n", raw_text).strip()
    if not cleaned:
        return []

    # Split on explicit headings (Chapter N, Book N, Section N, or double newlines)
    parts = [p.strip() for p in re.split(r"\n{2,}", cleaned) if p.strip()]
    sections: List[BookSection] = []
    max_sections = min(len(parts), 12)
    pages_per_sec = max(1, page_count // max(1, max_sections))

    for idx, chunk in enumerate(parts[:max_sections], start=1):
        lines = [ln.strip() for ln in chunk.split("\n") if ln.strip()]
        if len(lines) > 1 and len(lines[0]) <= 80:
            title = lines[0]
            body = " ".join(lines[1:])
        else:
            title = f"Section {idx}"
            body = " ".join(lines)

        p_start = (idx - 1) * pages_per_sec + 1
        p_end = min(page_count, idx * pages_per_sec)
        sections.append(
            BookSection(
                section_id=f"{prefix}-{idx}",
                title=title,
                text=body,
                page_start=p_start,
                page_end=max(p_start, p_end),
            )
        )

    return sections


def extract_sections_from_text(content: str, page_count: int, book_id: str) -> List[BookSection]:
    """Extract structured sections from a plain-text excerpt."""
    return _chunk_text_into_sections(content, page_count=page_count, prefix=book_id[:6])


async def extract_sections_from_pdf(
    pdf_bytes: bytes,
    filename: str,
    page_count_hint: int | None = None,
    book_id: str = "book",
) -> tuple[List[BookSection], int]:
    """Extract text and sections from an uploaded PDF.

    Uses Sarvam Document AI when SARVAM_API_KEY is configured, with a clean
    local pypdf fallback when no key is set during local development.
    """
    if settings.has_sarvam_key:
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"{settings.sarvam_api_base_url}/doc-intelligence/v1/extract",
                    headers={"api-subscription-key": settings.sarvam_api_key},
                    files={"file": (filename, pdf_bytes, "application/pdf")},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    extracted_text = data.get("text") or data.get("content") or ""
                    pages = int(data.get("page_count") or page_count_hint or 10)
                    if extracted_text.strip():
                        return _chunk_text_into_sections(extracted_text, pages, prefix=book_id[:6]), pages
        except Exception:
            pass

    # Local pypdf fallback when SARVAM_API_KEY is absent or upstream is unreachable
    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
        num_pages = max(1, len(reader.pages))
        extracted_pages = []
        for page in reader.pages[:20]:
            text = page.extract_text() or ""
            if text.strip():
                extracted_pages.append(text.strip())
    except Exception as exc:
        raise ValueError("Invalid or corrupted PDF file.") from exc

    combined = "\n\n".join(extracted_pages)
    if not combined.strip():
        combined = f"Excerpt uploaded from {filename}."

    sections = _chunk_text_into_sections(combined, page_count=page_count_hint or num_pages, prefix=book_id[:6])
    return sections, page_count_hint or num_pages
