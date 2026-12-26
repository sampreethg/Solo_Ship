"""Lazy section-level preferred-language narration using Sarvam Bulbul + translation with caching."""

from __future__ import annotations

import base64
import hashlib
from pathlib import Path
from typing import Tuple
import httpx

from backend.config import settings
from backend.models import BookSection, NarrateResponse, SupportedLanguage


_LANGUAGE_LABELS = {
    "en-IN": "English",
    "hi-IN": "Hindi",
    "ta-IN": "Tamil",
}


def _cache_key(book_id: str, section_id: str, target_language: str, speaker: str) -> str:
    raw = f"{book_id}:{section_id}:{target_language}:{speaker}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:20]


async def _translate_text(text: str, source_language: str, target_language: str) -> str:
    if source_language == target_language:
        return text

    if settings.has_sarvam_key:
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                resp = await client.post(
                    f"{settings.sarvam_api_base_url}/translate",
                    headers={
                        "api-subscription-key": settings.sarvam_api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "input": text[:1800],
                        "source_language_code": source_language,
                        "target_language_code": target_language,
                        "mode": "formal",
                    },
                )
                if resp.status_code == 200:
                    translated = resp.json().get("translated_text")
                    if translated:
                        return str(translated)
        except Exception:
            pass

    lang_name = _LANGUAGE_LABELS.get(target_language, target_language)
    return f"[{lang_name} preview — set SARVAM_API_KEY for live translation] {text}"


async def _synthesize_bulbul(text: str, target_language: str, speaker: str) -> Tuple[str | None, str]:
    if not settings.has_sarvam_key:
        return None, "mock"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{settings.sarvam_api_base_url}/text-to-speech",
                headers={
                    "api-subscription-key": settings.sarvam_api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "inputs": [text[:1000]],
                    "target_language_code": target_language,
                    "speaker": speaker,
                    "model": settings.sarvam_tts_model,
                },
            )
            if resp.status_code == 200:
                audios = resp.json().get("audios") or []
                if audios:
                    return str(audios[0]), "live"
    except Exception:
        pass

    return None, "mock"


async def narrate_section(
    book_id: str,
    section: BookSection,
    source_language: SupportedLanguage,
    target_language: SupportedLanguage,
    speaker: str = "anushka",
) -> NarrateResponse:
    """Return cached or freshly synthesized section narration."""
    key = _cache_key(book_id, section.section_id, target_language, speaker)
    audio_path: Path = settings.audio_cache_dir / f"{key}.wav"
    text_path: Path = settings.audio_cache_dir / f"{key}.txt"

    if audio_path.exists() and text_path.exists():
        audio_b64 = base64.b64encode(audio_path.read_bytes()).decode("ascii")
        translated = text_path.read_text(encoding="utf-8")
        return NarrateResponse(
            book_id=book_id,
            section_id=section.section_id,
            target_language=target_language,
            translated_text=translated,
            audio_base64=audio_b64,
            cached=True,
            mode="live",
            message="Loaded from local audio cache.",
        )

    translated = await _translate_text(section.text, source_language, target_language)
    audio_b64, mode = await _synthesize_bulbul(translated, target_language, speaker)

    if audio_b64:
        try:
            audio_path.write_bytes(base64.b64decode(audio_b64))
            text_path.write_text(translated, encoding="utf-8")
        except Exception:
            pass
        return NarrateResponse(
            book_id=book_id,
            section_id=section.section_id,
            target_language=target_language,
            translated_text=translated,
            audio_base64=audio_b64,
            cached=False,
            mode="live",
            message="Synthesized via Sarvam Bulbul.",
        )

    return NarrateResponse(
        book_id=book_id,
        section_id=section.section_id,
        target_language=target_language,
        translated_text=translated,
        audio_base64=None,
        cached=False,
        mode="mock",
        message="Running in dev preview mode (set SARVAM_API_KEY in backend/.env for live Bulbul audio).",
    )
