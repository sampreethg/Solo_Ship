"""Context-aware word meaning lookup powered by Sarvam 105B with free dictionary fallback."""

from __future__ import annotations

import asyncio
import json
import re
from typing import Dict, List, Tuple
from urllib.parse import quote

import httpx

from backend.config import settings
from backend.models import SupportedLanguage, WordDefineResponse
from backend.services.audio_narrator import _translate_text

_CACHE_MAX = 500
_MEANING_CACHE: Dict[Tuple[str, str], WordDefineResponse] = {}


def _clean_word(raw: str) -> str:
    cleaned = re.sub(r"\s+", " ", (raw or "").strip())
    # Strip surrounding quotes/punctuation while keeping internal hyphens/apostrophes
    cleaned = cleaned.strip(" \t\r\n\"'“”‘’.,;:!?()[]{}—–-")
    return cleaned


def _ask_sarvam_105b(word: str, context: str, target_language: str) -> WordDefineResponse | None:
    if not settings.has_sarvam_key:
        return None
    try:
        from sarvamai import SarvamAI

        lang_note = (
            f"Also include translated_meaning in BCP-47 language '{target_language}'."
            if target_language != "en-IN"
            else "Set translated_meaning to empty string."
        )
        client = SarvamAI(api_subscription_key=settings.sarvam_api_key)
        resp = client.chat.completions(
            model=settings.sarvam_llm_model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a concise dictionary assistant for book readers. "
                        "Explain the requested word or short phrase clearly as used in the passage context. "
                        "Return ONLY valid JSON with keys: part_of_speech (string), meaning (1 clear sentence), "
                        "example (1 short example sentence or empty string), synonyms (list of up to 3 short words), "
                        f"translated_meaning (string). {lang_note}"
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Word/Phrase: {word}\n"
                        f"Context: {context[:400] if context else '(none)'}"
                    ),
                },
            ],
            temperature=0.1,
        )
        raw_text = (resp.choices[0].message.content or "").strip()
        if raw_text.startswith("```"):
            raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text).strip()
        data = json.loads(raw_text)
        meaning = str(data.get("meaning", "")).strip()
        if not meaning:
            return None
        synonyms_raw = data.get("synonyms") or []
        synonyms: List[str] = [str(s).strip() for s in synonyms_raw if str(s).strip()][:3]
        translated = str(data.get("translated_meaning", "")).strip() or None
        return WordDefineResponse(
            word=word,
            part_of_speech=str(data.get("part_of_speech", "")).strip() or None,
            meaning=meaning,
            translated_meaning=translated if target_language != "en-IN" else None,
            example=str(data.get("example", "")).strip() or None,
            synonyms=synonyms,
            target_language=target_language,  # type: ignore[arg-type]
            source="sarvam-105b",
            found=True,
        )
    except Exception:
        return None


async def _lookup_public_dictionary(word: str, target_language: SupportedLanguage) -> WordDefineResponse | None:
    single = word.split()[0] if word else ""
    if not single or not re.match(r"^[a-zA-Z'-]+$", single):
        return None
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"https://api.dictionaryapi.dev/api/v2/entries/en/{quote(single.lower())}"
            )
            if resp.status_code != 200:
                return None
            entries = resp.json()
            if not isinstance(entries, list) or not entries:
                return None
            meanings = entries[0].get("meanings") or []
            if not meanings:
                return None
            first = meanings[0]
            defs = first.get("definitions") or []
            if not defs:
                return None
            definition_text = str(defs[0].get("definition", "")).strip()
            if not definition_text:
                return None
            pos = str(first.get("partOfSpeech", "")).strip() or None
            example = str(defs[0].get("example", "")).strip() or None
            syns = [str(s).strip() for s in (first.get("synonyms") or []) if str(s).strip()][:3]

            translated_meaning = None
            if target_language != "en-IN":
                t = await _translate_text(definition_text, "en-IN", target_language)
                if t and not t.startswith("["):
                    translated_meaning = t

            return WordDefineResponse(
                word=word,
                part_of_speech=pos,
                meaning=definition_text,
                translated_meaning=translated_meaning,
                example=example,
                synonyms=syns,
                target_language=target_language,
                source="dictionaryapi",
                found=True,
            )
    except Exception:
        return None


async def define_word(
    raw_word: str,
    context: str = "",
    target_language: SupportedLanguage = "en-IN",
) -> WordDefineResponse:
    word = _clean_word(raw_word)
    if not word:
        return WordDefineResponse(
            word="",
            meaning="Select a single word or short phrase to see its meaning.",
            target_language=target_language,
            source="none",
            found=False,
        )

    cache_key = (word.lower(), target_language)
    # Use cache when no sentence-specific nuance is needed or after first lookup
    if cache_key in _MEANING_CACHE:
        cached = _MEANING_CACHE[cache_key]
        return cached.model_copy(update={"word": word})

    result = await asyncio.to_thread(_ask_sarvam_105b, word, context, target_language)
    if result is None:
        result = await _lookup_public_dictionary(word, target_language)

    if result is None:
        return WordDefineResponse(
            word=word,
            meaning=f"No dictionary entry found for “{word}”. Try selecting a single common word.",
            target_language=target_language,
            source="none",
            found=False,
        )

    if len(_MEANING_CACHE) >= _CACHE_MAX:
        _MEANING_CACHE.pop(next(iter(_MEANING_CACHE)), None)
    _MEANING_CACHE[cache_key] = result
    return result
