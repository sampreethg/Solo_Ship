"""Voice-to-English recall service using Sarvam Saaras V4 (STT) + Mayura / Sarvam-Translate."""

from __future__ import annotations

from typing import Optional
import httpx

from backend.config import settings


_MAYURA_SUPPORTED = {
    "en-IN", "hi-IN", "bn-IN", "gu-IN", "kn-IN",
    "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN",
}


async def translate_to_english(
    text: str,
    source_language: str = "auto",
) -> tuple[str, str]:
    """Translate user recall answer to English.

    Tries Mayura (`mayura:v1`) first for major Indic languages, then falls back
    to Sarvam-Translate (`sarvam-translate:v1`) for broader coverage.
    Returns (english_text, model_used).
    """
    cleaned = text.strip()
    if not cleaned:
        return "", "none"

    if source_language == "en-IN":
        return cleaned, "passthrough"

    if not settings.has_sarvam_key:
        return cleaned, "mock"

    headers = {
        "api-subscription-key": settings.sarvam_api_key,
        "Content-Type": "application/json",
    }

    # Try Mayura first when language is supported or auto
    candidates = (
        ["mayura:v1", "sarvam-translate:v1"]
        if source_language in _MAYURA_SUPPORTED or source_language == "auto"
        else ["sarvam-translate:v1", "mayura:v1"]
    )

    async with httpx.AsyncClient(timeout=25.0) as client:
        for model in candidates:
            try:
                payload: dict[str, object] = {
                    "input": cleaned[:950],
                    "source_language_code": source_language,
                    "target_language_code": "en-IN",
                    "model": model,
                }
                if model == "mayura:v1":
                    payload["mode"] = "formal"
                resp = await client.post(
                    f"{settings.sarvam_api_base_url}/translate",
                    headers=headers,
                    json=payload,
                )
                if resp.status_code == 200:
                    translated = (resp.json().get("translated_text") or "").strip()
                    if translated:
                        return translated, model
            except Exception:
                continue

    return cleaned, "fallback"


async def transcribe_and_translate_audio(
    audio_bytes: bytes,
    filename: str = "recall.webm",
    content_type: str = "audio/webm",
    language_code: Optional[str] = "unknown",
) -> dict[str, object]:
    """Transcribe spoken recall answer with Saaras V4 (`saaras:v4`) and translate to English."""
    if not settings.has_sarvam_key:
        return {
            "original_transcript": "",
            "english_text": "",
            "detected_language": language_code or "unknown",
            "stt_model": "saaras:v4",
            "translation_model": "mock",
            "mode": "mock",
            "message": "SARVAM_API_KEY is not configured.",
        }

    transcript = ""
    detected_lang = language_code or "unknown"
    stt_model_used = "saaras:v4"

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                f"{settings.sarvam_api_base_url}/speech-to-text",
                headers={"api-subscription-key": settings.sarvam_api_key},
                files={"file": (filename, audio_bytes, content_type)},
                data={
                    "model": "saaras:v4",
                    "language_code": language_code or "unknown",
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                transcript = (data.get("transcript") or "").strip()
                detected_lang = data.get("language_code") or detected_lang
            else:
                # Try saaras:v3 if account model alias differs
                resp2 = await client.post(
                    f"{settings.sarvam_api_base_url}/speech-to-text",
                    headers={"api-subscription-key": settings.sarvam_api_key},
                    files={"file": (filename, audio_bytes, content_type)},
                    data={
                        "model": "saaras:v3",
                        "language_code": language_code or "unknown",
                    },
                )
                if resp2.status_code == 200:
                    data = resp2.json()
                    transcript = (data.get("transcript") or "").strip()
                    detected_lang = data.get("language_code") or detected_lang
                    stt_model_used = "saaras:v3"
                else:
                    return {
                        "original_transcript": "",
                        "english_text": "",
                        "detected_language": detected_lang,
                        "stt_model": stt_model_used,
                        "translation_model": "none",
                        "mode": "error",
                        "message": f"Speech-to-text failed (HTTP {resp.status_code}).",
                    }
    except Exception as exc:
        return {
            "original_transcript": "",
            "english_text": "",
            "detected_language": detected_lang,
            "stt_model": stt_model_used,
            "translation_model": "none",
            "mode": "error",
            "message": f"Speech-to-text error ({type(exc).__name__}).",
        }

    if not transcript:
        return {
            "original_transcript": "",
            "english_text": "",
            "detected_language": detected_lang,
            "stt_model": stt_model_used,
            "translation_model": "none",
            "mode": "live",
            "message": "No speech detected. Please try speaking clearly again.",
        }

    src_lang = detected_lang if detected_lang and detected_lang != "unknown" else "auto"
    english_text, tr_model = await translate_to_english(transcript, source_language=src_lang)

    return {
        "original_transcript": transcript,
        "english_text": english_text,
        "detected_language": detected_lang,
        "stt_model": stt_model_used,
        "translation_model": tr_model,
        "mode": "live",
        "message": f"Transcribed with {stt_model_used} and translated with {tr_model}.",
    }
