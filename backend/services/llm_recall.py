"""Sarvam 105B client for grounded recall question generation and citation-backed grading."""

from __future__ import annotations

import asyncio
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
    difficulty: str = "medium",
) -> List[RecallQuestion]:
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", section.text) if len(s.strip()) > 25]
    if not sentences:
        sentences = [section.text]

    diff = difficulty if difficulty in ("easy", "medium", "hard") else "medium"
    prompts_by_diff = {
        "easy": [
            f"In '{section.title}' from {book.title}, what main idea does the author state directly?",
            f"Identify one key term or example mentioned in '{section.title}' and explain what it means.",
            f"What simple takeaway can a reader remember right after reading '{section.title}'?",
            f"Which behavior or habit does the author encourage in '{section.title}'?",
            f"Summarize the opening thought of '{section.title}' in one clear sentence.",
        ],
        "medium": [
            f"In '{section.title}' from {book.title}, what core principle does the author emphasize?",
            f"Summarize the key analogy or reasoning used in '{section.title}' in your own words.",
            f"How would you apply the central lesson from '{section.title}' to daily reading or practice?",
            f"Which idea in '{section.title}' contrasts common behavior with the author's recommended approach?",
            f"Give one concrete takeaway directly supported by '{section.title}'.",
        ],
        "hard": [
            f"Critically analyze the underlying argument in '{section.title}' from {book.title}: what assumption supports it?",
            f"Contrast the author's position in '{section.title}' with an opposing real-world habit, citing evidence from the passage.",
            f"Synthesize how the reasoning in '{section.title}' connects cause and consequence in the author's broader philosophy.",
            f"What subtle tension or boundary condition is implied in '{section.title}', and how does the author resolve it?",
            f"Defend or evaluate the central claim of '{section.title}' using specific concepts from the excerpt.",
        ],
    }
    prompts = prompts_by_diff[diff]

    questions: List[RecallQuestion] = []
    for i in range(num_questions):
        ref = sentences[i % len(sentences)]
        questions.append(
            RecallQuestion(
                question_id=f"q-{uuid.uuid4().hex[:8]}",
                section_id=section.section_id,
                prompt=prompts[i % len(prompts)],
                difficulty=diff,  # type: ignore[arg-type]
                expected_keywords=_extract_keywords(ref, limit=5),
                reference_excerpt=ref,
            )
        )
    return questions


def _generate_with_sarvam_105b(system_prompt: str, user_prompt: str) -> str:
    from sarvamai import SarvamAI

    client = SarvamAI(api_subscription_key=settings.sarvam_api_key)
    resp = client.chat.completions(
        model=settings.sarvam_llm_model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        temperature=0.3,
    )
    return (resp.choices[0].message.content or "").strip()


async def generate_recall_questions(
    book: BookRecord,
    section: BookSection,
    target_language: str = "en-IN",
    num_questions: int = 3,
    difficulty: str = "medium",
) -> List[RecallQuestion]:
    """Generate grounded active-recall questions using Sarvam 105B (with dev fallback)."""
    diff = difficulty if difficulty in ("easy", "medium", "hard") else "medium"
    difficulty_guidance = {
        "easy": "Focus on direct comprehension and core definitions explicitly stated in the passage.",
        "medium": "Focus on conceptual explanation, analogies, and practical application grounded in the passage.",
        "hard": "Focus on deep synthesis, critical reasoning, subtle contrasts, and implications grounded in the passage.",
    }[diff]

    if settings.has_sarvam_key:
        system_prompt = (
            "You are a grounded reading coach. Generate active-recall questions strictly from "
            "the provided book section. Return ONLY a valid JSON array of objects with keys: "
            "prompt, difficulty (easy|medium|hard), expected_keywords (list of strings), reference_excerpt."
        )
        user_prompt = (
            f"Book: {book.title}\nSection: {section.title}\nLanguage: {target_language}\n"
            f"Target Difficulty: {diff} ({difficulty_guidance})\n"
            f"Count: {num_questions}\n\nText:\n{section.text}"
        )
        try:
            content = await asyncio.to_thread(_generate_with_sarvam_105b, system_prompt, user_prompt)
            # Strip optional markdown code fences
            if content.startswith("```"):
                content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content).strip()
            parsed = json.loads(content)
            if isinstance(parsed, list) and parsed:
                return [
                    RecallQuestion(
                        question_id=f"q-{uuid.uuid4().hex[:8]}",
                        section_id=section.section_id,
                        prompt=str(item.get("prompt", "")).strip(),
                        difficulty=item.get("difficulty", diff)
                        if item.get("difficulty") in ("easy", "medium", "hard")
                        else diff,
                        expected_keywords=[str(k) for k in item.get("expected_keywords", [])][:6],
                        reference_excerpt=str(item.get("reference_excerpt", section.text[:180])),
                    )
                    for item in parsed[:num_questions]
                    if item.get("prompt")
                ]
        except Exception:
            pass

    return _fallback_questions(book, section, num_questions, difficulty=diff)


def _grade_with_sarvam_105b(
    question_prompt: str,
    reference_excerpt: str,
    user_answer: str,
) -> tuple[float, str, str] | None:
    """Semantically grade a user's recall answer with Sarvam 105B.

    Returns (score_0_to_1, feedback, citation_quote) or None on failure.
    """
    if not settings.has_sarvam_key or not user_answer.strip():
        return None
    try:
        from sarvamai import SarvamAI

        client = SarvamAI(api_subscription_key=settings.sarvam_api_key)
        resp = client.chat.completions(
            model=settings.sarvam_llm_model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a fair, grounded reading-recall grader. Compare the user's answer "
                        "strictly against the reference excerpt. Return ONLY a valid JSON object with "
                        "keys: score (decimal 0.0 to 1.0), feedback (1 concise coaching sentence), "
                        "and citation_quote (short exact quote from the excerpt)."
                    ),
                },
                {
                    "role": "user",
                    "content": (
                        f"Question: {question_prompt}\n"
                        f"Reference Excerpt: {reference_excerpt}\n"
                        f"User Answer: {user_answer}"
                    ),
                },
            ],
            temperature=0.1,
        )
        content = (resp.choices[0].message.content or "").strip()
        if content.startswith("```"):
            content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content).strip()
        parsed = json.loads(content)
        score = round(max(0.0, min(1.0, float(parsed.get("score", 0.0)))), 2)
        feedback = str(parsed.get("feedback", "")).strip()
        quote = str(parsed.get("citation_quote", "")).strip()
        if feedback:
            return score, feedback, quote
    except Exception:
        return None
    return None


async def grade_recall_answers(
    book: BookRecord,
    questions: List[RecallQuestion],
    answers: List[RecallAnswerItem],
) -> Tuple[List[QuestionGrade], float, float]:
    """Grade user answers against grounded section citations using Sarvam 105B + Prism.

    Falls back to a fast keyword/depth heuristic if the live call fails or times out.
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

        live_grade = await asyncio.to_thread(
            _grade_with_sarvam_105b,
            question_prompt=q.prompt,
            reference_excerpt=q.reference_excerpt or (section.text[:450] if section else ""),
            user_answer=user_ans,
        )

        if live_grade is not None:
            score, feedback, quote = live_grade
            if quote:
                citation += f' — "{quote}"'
        else:
            # Fast keyword & length fallback when offline or live call fails
            ans_lower = user_ans.lower()
            kw_hits = sum(1 for kw in q.expected_keywords if kw.lower() in ans_lower)
            kw_ratio = kw_hits / max(1, len(q.expected_keywords))
            word_count = len(user_ans.split())
            depth_factor = min(1.0, word_count / 18.0)

            score = round(
                max(0.15 if word_count >= 3 else 0.0, min(1.0, 0.55 * kw_ratio + 0.45 * depth_factor)),
                2,
            )
            if score >= 0.8:
                feedback = "Strong grounded recall! You captured the core concept clearly."
            elif score >= 0.5:
                feedback = "Solid start. Add one more specific detail from the excerpt to strengthen retention."
            else:
                feedback = "Review this section briefly and try restating the main idea in your own words."

        conf = await calibrate_confidence(
            question_prompt=q.prompt,
            user_answer=user_ans,
            reference_excerpt=q.reference_excerpt,
            difficulty=q.difficulty,
        )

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
