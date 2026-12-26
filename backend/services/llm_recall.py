"""Sarvam 105B client for grounded recall question generation and citation-backed grading."""

from __future__ import annotations

import json
import re
import uuid
from typing import List, Tuple
import httpx

from backend.config import settings
from backend.models import BookRecord, BookSection, QuestionGrade, RecallAnswerItem, RecallQuestion
from backend.services.prism_router import calibrate_confidence


def _extract_keywords(text: str, limit: int = 5) -> List[str]:
    stop = {
        "the", "and", "that", "with", "from", "this", "into", "your", "have", "more",
        "they", "them", "when", "what", "which", "will", "then", "also", "other", "their",
    }
    words = re.findall(r"[a-zA-Z]{5,}", text.lower())
    seen: List[str] = []
    for w in words:
        if w not in stop and w not in seen:
            seen.append(w)
        if len(seen) >= limit:
            break
    return seen


def _fallback_questions(
    book: BookRecord,
    section: BookSection,
    num_questions: int,
) -> List[RecallQuestion]:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", section.text) if len(s.strip()) > 25]
    if not sentences:
        sentences = [section.text]

    prompts = [
        f"In '{section.title}' from {book.title}, what core principle does the author emphasize?",
        f"Summarize the key analogy or reasoning used in '{section.title}' in your own words.",
        f"How would you apply the central lesson from '{section.title}' to daily reading or practice?",
        f"Which idea in '{section.title}' contrasts common behavior with the author's recommended approach?",
        f"Give one concrete takeaway directly supported by '{section.title}'.",
    ]
    difficulties = ["easy", "medium", "hard", "medium", "hard"]

    questions: List[RecallQuestion] = []
    for i in range(num_questions):
        ref = sentences[i % len(sentences)]
        questions.append(
            RecallQuestion(
                question_id=f"q-{uuid.uuid4().hex[:8]}",
                section_id=section.section_id,
                prompt=prompts[i % len(prompts)],
                difficulty=difficulties[i % len(difficulties)],  # type: ignore[arg-type]
                expected_keywords=_extract_keywords(ref, limit=5),
                reference_excerpt=ref,
            )
        )
    return questions


async def generate_recall_questions(
    book: BookRecord,
    section: BookSection,
    target_language: str = "en-IN",
    num_questions: int = 3,
) -> List[RecallQuestion]:
    """Generate grounded active-recall questions using Sarvam 105B (with dev fallback)."""
    if settings.has_sarvam_key:
        system_prompt = (
            "You are a grounded reading coach. Generate active-recall questions strictly from "
            "the provided book section. Return valid JSON array items with keys: "
            "prompt, difficulty (easy|medium|hard), expected_keywords (list of strings), reference_excerpt."
        )
        user_prompt = (
            f"Book: {book.title}\nSection: {section.title}\nLanguage: {target_language}\n"
            f"Count: {num_questions}\n\nText:\n{section.text}"
        )
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"{settings.sarvam_api_base_url}/v1/chat/completions",
                    headers={
                        "api-subscription-key": settings.sarvam_api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "model": settings.sarvam_llm_model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.3,
                    },
                )
                if resp.status_code == 200:
                    content = resp.json()["choices"][0]["message"]["content"]
                    parsed = json.loads(content)
                    if isinstance(parsed, list) and parsed:
                        return [
                            RecallQuestion(
                                question_id=f"q-{uuid.uuid4().hex[:8]}",
                                section_id=section.section_id,
                                prompt=str(item.get("prompt", "")).strip(),
                                difficulty=item.get("difficulty", "medium")
                                if item.get("difficulty") in ("easy", "medium", "hard")
                                else "medium",
                                expected_keywords=[str(k) for k in item.get("expected_keywords", [])][:6],
                                reference_excerpt=str(item.get("reference_excerpt", section.text[:180])),
                            )
                            for item in parsed[:num_questions]
                            if item.get("prompt")
                        ]
        except Exception:
            pass

    return _fallback_questions(book, section, num_questions)


async def grade_recall_answers(
    book: BookRecord,
    questions: List[RecallQuestion],
    answers: List[RecallAnswerItem],
) -> Tuple[List[QuestionGrade], float, float]:
    """Grade user answers against grounded section citations.

    Returns (grades, session_accuracy_0_to_1, overall_prism_confidence).
    """
    answer_map = {a.question_id: a.answer.strip() for a in answers}
    section_map = {s.section_id: s for s in book.sections}

    grades: List[QuestionGrade] = []
    for q in questions:
        user_ans = answer_map.get(q.question_id, "")
        section = section_map.get(q.section_id)
        citation = f"{book.title} — {section.title}" if section else book.title
        if section:
            citation += f" (pp. {section.page_start}-{section.page_end})"

        # Keyword & length grounding heuristic (used in fallback or to verify live model)
        ans_lower = user_ans.lower()
        kw_hits = sum(1 for kw in q.expected_keywords if kw.lower() in ans_lower)
        kw_ratio = kw_hits / max(1, len(q.expected_keywords))
        word_count = len(user_ans.split())
        depth_factor = min(1.0, word_count / 18.0)

        score = round(max(0.15 if word_count >= 3 else 0.0, min(1.0, 0.55 * kw_ratio + 0.45 * depth_factor)), 2)

        conf = await calibrate_confidence(
            question_prompt=q.prompt,
            user_answer=user_ans,
            reference_excerpt=q.reference_excerpt,
            difficulty=q.difficulty,
        )

        if score >= 0.8:
            feedback = "Strong grounded recall! You captured the core concept clearly."
        elif score >= 0.5:
            feedback = "Solid start. Add one more specific detail from the excerpt to strengthen retention."
        else:
            feedback = "Review this section briefly and try restating the main idea in your own words."

        grades.append(
            QuestionGrade(
                question_id=q.question_id,
                section_id=q.section_id,
                score=score,
                feedback=feedback,
                citation=citation,
                prism_confidence=conf,
            )
        )

    if not grades:
        return [], 0.0, 0.5

    avg_score = round(sum(g.score for g in grades) / len(grades), 4)
    avg_conf = round(sum(g.prism_confidence for g in grades) / len(grades), 4)
    return grades, avg_score, avg_conf
