"""Lazy section-level preferred-language narration using Sarvam Bulbul + translation with caching.

When Supabase Storage is configured (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY),
audio WAV files are stored in the private bucket (`narration-audio`) and served
via short-lived signed URLs (300s TTL). Falls back to local disk cache otherwise.
"""

from __future__ import annotations

import base64
import hashlib
from pathlib import Path
from typing import Optional, Tuple
import httpx

from backend.config import settings
from backend.models import BookSection, NarrateResponse, SupportedLanguage


_SIGNED_URL_TTL_SECONDS = 300

_LANGUAGE_LABELS = {
    "en-IN": "English",
    "hi-IN": "Hindi",
    "bn-IN": "Bengali",
    "ta-IN": "Tamil",
    "te-IN": "Telugu",
    "kn-IN": "Kannada",
    "ml-IN": "Malayalam",
    "mr-IN": "Marathi",
    "gu-IN": "Gujarati",
    "pa-IN": "Punjabi",
    "od-IN": "Odia",
}


def _cache_key(book_id: str, section_id: str, target_language: str, speaker: str) -> str:
    raw = f"v2:{book_id}:{section_id}:{target_language}:{speaker}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:20]


def _supabase_headers(content_type: Optional[str] = None) -> dict[str, str]:
    headers = {
        "apikey": settings.supabase_service_role_key,
        "Authorization": f"Bearer {settings.supabase_service_role_key}",
    }
    if content_type:
        headers["Content-Type"] = content_type
    return headers


async def _create_signed_url(object_path: str) -> Optional[str]:
    if not settings.has_supabase_storage:
        return None
    bucket = settings.supabase_audio_bucket
    endpoint = f"{settings.supabase_url}/storage/v1/object/sign/{bucket}/{object_path}"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                endpoint,
                headers=_supabase_headers("application/json"),
                json={"expiresIn": _SIGNED_URL_TTL_SECONDS},
            )
            if resp.status_code == 200:
                signed_path = resp.json().get("signedURL") or ""
                if signed_path:
                    if signed_path.startswith("http"):
                        return signed_path
                    return f"{settings.supabase_url}/storage/v1{signed_path}"
    except Exception:
        pass
    return None


async def _upload_to_supabase(object_path: str, data: bytes, content_type: str) -> bool:
    if not settings.has_supabase_storage:
        return False
    bucket = settings.supabase_audio_bucket
    endpoint = f"{settings.supabase_url}/storage/v1/object/{bucket}/{object_path}"
    headers = _supabase_headers(content_type)
    headers["x-upsert"] = "true"
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(endpoint, headers=headers, content=data)
            return resp.status_code in (200, 201)
    except Exception:
        return False


async def _download_text_from_supabase(object_path: str) -> Optional[str]:
    if not settings.has_supabase_storage:
        return None
    bucket = settings.supabase_audio_bucket
    endpoint = f"{settings.supabase_url}/storage/v1/object/authenticated/{bucket}/{object_path}"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(endpoint, headers=_supabase_headers())
            if resp.status_code == 200:
                return resp.text
    except Exception:
        pass
    return None


async def _translate_text(text: str, source_language: str, target_language: str) -> str:
    if source_language == target_language:
        return text

    # Keep under mayura:v1's 1000-char limit and aligned with bulbul:v3's 500-char TTS limit
    source_snippet = _trim_to_tts_limit(text, max_chars=480)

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
                        "input": source_snippet,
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
    return f"[{lang_name} translation unavailable] {source_snippet}"


def _trim_to_tts_limit(text: str, max_chars: int = 480) -> str:
    cleaned = " ".join(text.split())
    if len(cleaned) <= max_chars:
        return cleaned
    snippet = cleaned[:max_chars]
    last_end = max(snippet.rfind(". "), snippet.rfind("! "), snippet.rfind("? "))
    if last_end > 120:
        return snippet[: last_end + 1]
    return snippet.rsplit(" ", 1)[0]


async def _synthesize_bulbul(text: str, target_language: str, speaker: str) -> Tuple[str | None, str]:
    if not settings.has_sarvam_key:
        return None, "mock"

    # Map deprecated bulbul:v2 speakers to valid bulbul:v3 voices
    safe_speaker = "priya" if not speaker or speaker == "anushka" else speaker
    tts_input = _trim_to_tts_limit(text, max_chars=480)

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{settings.sarvam_api_base_url}/text-to-speech",
                headers={
                    "api-subscription-key": settings.sarvam_api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "inputs": [tts_input],
                    "target_language_code": target_language,
                    "speaker": safe_speaker,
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
    speaker: str = "priya",
) -> NarrateResponse:
    """Return cached (Supabase signed URL or local disk) or freshly synthesized narration."""
    key = _cache_key(book_id, section.section_id, target_language, speaker)
    audio_obj = f"{key}.wav"
    text_obj = f"{key}.txt"

    # 1. Check private Supabase Storage cache first
    if settings.has_supabase_storage:
        signed_url = await _create_signed_url(audio_obj)
        if signed_url:
            cached_text = await _download_text_from_supabase(text_obj) or section.text
            return NarrateResponse(
                book_id=book_id,
                section_id=section.section_id,
                target_language=target_language,
                translated_text=cached_text,
                audio_url=signed_url,
                cached=True,
                mode="live",
                message="Loaded from private Supabase Storage cache (signed URL).",
            )

    # 2. Check local disk cache fallback
    audio_path: Path = settings.audio_cache_dir / audio_obj
    text_path: Path = settings.audio_cache_dir / text_obj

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

    # 3. Synthesize fresh translation + Bulbul audio
    translated = await _translate_text(section.text, source_language, target_language)
    audio_b64, mode = await _synthesize_bulbul(translated, target_language, speaker)

    if audio_b64:
        wav_bytes = base64.b64decode(audio_b64)
        # Upload to private Supabase Storage bucket if configured
        if settings.has_supabase_storage:
            uploaded = await _upload_to_supabase(audio_obj, wav_bytes, "audio/wav")
            await _upload_to_supabase(text_obj, translated.encode("utf-8"), "text/plain; charset=utf-8")
            if uploaded:
                signed_url = await _create_signed_url(audio_obj)
                if signed_url:
                    return NarrateResponse(
                        book_id=book_id,
                        section_id=section.section_id,
                        target_language=target_language,
                        translated_text=translated,
                        audio_url=signed_url,
                        cached=False,
                        mode="live",
                        message="Synthesized via Sarvam Bulbul & cached in Supabase Storage.",
                    )

        # Fallback to local disk cache
        try:
            audio_path.write_bytes(wav_bytes)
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
