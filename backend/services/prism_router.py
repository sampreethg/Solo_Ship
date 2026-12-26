"""Sarvam Prism client for calibrated difficulty and confidence checks."""

from __future__ import annotations

import httpx

from backend.config import settings


async def calibrate_confidence(
    question_prompt: str,
    user_answer: str,
    reference_excerpt: str,
    difficulty: str = "medium",
) -> float:
    """Return a calibrated confidence score in [0.5, 1.0].

    Uses Sarvam Prism when SARVAM_API_KEY is set; otherwise computes a
    deterministic local calibration for development.
    """
    if settings.has_sarvam_key:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"{settings.sarvam_api_base_url}/v1/chat/completions",
                    headers={
                        "api-subscription-key": settings.sarvam_api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": settings.sarvam_prism_model,
                        "messages": [
                            {
                                "role": "system",
                                "content": "Return only a decimal number between 0.50 and 1.00 representing calibrated recall confidence.",
                            },
                            {
                                "role": "user",
                                "content": (
                                    f"Difficulty: {difficulty}\nQuestion: {question_prompt}\n"
                                    f"Reference: {reference_excerpt}\nAnswer: {user_answer}"
                                ),
                            },
                        ],
                        "temperature": 0.0,
                    },
                )
                if resp.status_code == 200:
                    raw = resp.json()["choices"][0]["message"]["content"].strip()
                    val = float(raw)
                    return round(max(0.5, min(1.0, val)), 2)
        except Exception:
            pass

    # Deterministic local calibration fallback
    words = len(user_answer.split())
    diff_adj = {"easy": 0.03, "medium": 0.0, "hard": -0.02}.get(difficulty, 0.0)
    base = 0.72 + min(0.22, words * 0.012) + diff_adj
    return round(max(0.5, min(0.98, base)), 2)
