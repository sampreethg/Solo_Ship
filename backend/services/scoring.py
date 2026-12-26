"""Server-side scoring engine for Solo_Ship.

Keep exact weighting constants and calibration curves server-side.
Do NOT duplicate these constants in public-facing documentation.
"""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Dict, List


# Internal server-side calibration constants
_REFERENCE_PAGES = 220.0
_MIN_SCALE_FACTOR = 0.65
_MAX_SCALE_FACTOR = 1.85
_LOG_SLOPE = 0.48

_WEIGHT_RECALL_ACCURACY = 0.68
_WEIGHT_VERIFIED_DEPTH = 0.18
_WEIGHT_STREAK_CONSISTENCY = 0.14

_MAX_VERIFIED_SESSIONS_BONUS = 6.0
_MAX_STREAK_BONUS_DAYS = 30.0
_QUALITY_GATE_EXPONENT = 1.25


@dataclass(frozen=True)
class ReaderBookStats:
    """Aggregated reading & recall metrics for one reader on one book."""

    username: str
    book_id: str
    page_count: int
    recall_accuracy: float  # 0.0 to 1.0 (or 0 to 100 normalized internally)
    verified_sessions: int
    streak_days: int = 1
    prism_confidence: float = 0.85


def _normalize_accuracy(value: float) -> float:
    if value > 1.0:
        value = value / 100.0
    return max(0.0, min(1.0, value))


def book_scale_factor(page_count: int) -> float:
    """Smooth page-scale multiplier.

    Short books remain competitive when recall quality is tight, while
    larger books earn sub-linear credit so volume alone cannot dominate.
    """
    safe_pages = max(10, int(page_count))
    raw = 1.0 + _LOG_SLOPE * math.log10(safe_pages / _REFERENCE_PAGES)
    return round(max(_MIN_SCALE_FACTOR, min(_MAX_SCALE_FACTOR, raw)), 4)


def per_book_score(stats: ReaderBookStats) -> float:
    """Compute a reader's weighted score for a single book."""
    acc = _normalize_accuracy(stats.recall_accuracy)
    conf = max(0.5, min(1.0, stats.prism_confidence))

    # Recall quality drives the majority of points and gates page-scale credit.
    quality_core = (acc ** _QUALITY_GATE_EXPONENT) * 100.0
    depth_norm = min(1.0, max(0, stats.verified_sessions) / _MAX_VERIFIED_SESSIONS_BONUS)
    streak_norm = min(1.0, max(0, stats.streak_days) / _MAX_STREAK_BONUS_DAYS)

    base = (
        _WEIGHT_RECALL_ACCURACY * quality_core
        + _WEIGHT_VERIFIED_DEPTH * (depth_norm * 100.0)
        + _WEIGHT_STREAK_CONSISTENCY * (streak_norm * 100.0)
    )

    scale = book_scale_factor(stats.page_count)
    # Confidence weighting ensures calibrated recall sessions count most.
    score = base * scale * (0.85 + 0.15 * conf)
    return round(score, 2)


def overall_leaderboard(
    stats_by_reader: Dict[str, List[ReaderBookStats]],
) -> List[Dict[str, object]]:
    """Build the overall weighted leaderboard across all books per reader.

    Returns a sorted list of dicts with rank, username, score, and aggregate stats.
    """
    rows: List[Dict[str, object]] = []

    for username, book_stats_list in stats_by_reader.items():
        if not book_stats_list:
            continue

        book_scores = sorted((per_book_score(s) for s in book_stats_list), reverse=True)
        # Diminishing marginal weight across extra books prevents short-book grinding.
        weighted_total = 0.0
        for idx, b_score in enumerate(book_scores):
            weighted_total += b_score * (0.82 ** idx)

        avg_accuracy = (
            sum(_normalize_accuracy(s.recall_accuracy) for s in book_stats_list)
            / len(book_stats_list)
        )
        total_verified = sum(max(0, s.verified_sessions) for s in book_stats_list)
        best_streak = max((max(0, s.streak_days) for s in book_stats_list), default=1)

        rows.append(
            {
                "username": username,
                "score": round(weighted_total, 2),
                "recall_accuracy": round(avg_accuracy * 100.0, 1),
                "books_read": len(book_stats_list),
                "streak_days": best_streak,
                "verified_sessions": total_verified,
            }
        )

    rows.sort(
        key=lambda r: (
            -float(r["score"]),
            -float(r["recall_accuracy"]),
            -int(r["verified_sessions"]),
            str(r["username"]).lower(),
        )
    )

    for rank, row in enumerate(rows, start=1):
        row["rank"] = rank

    return rows
