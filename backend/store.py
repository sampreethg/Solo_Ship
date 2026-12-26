from __future__ import annotations

from datetime import date, timedelta
from typing import Dict, List, Optional

from backend.models import BookRecord, BookSection, RecallSession, UserProfile
from backend.services.scoring import ReaderBookStats


class ArenaStore:
    """In-memory hackathon store pre-seeded with public-domain classics & demo readers."""

    def __init__(self) -> None:
        self.users: Dict[str, UserProfile] = {}
        self.books: Dict[str, BookRecord] = {}
        self.sessions: Dict[str, RecallSession] = {}
        # username -> book_id -> ReaderBookStats
        self.reader_book_stats: Dict[str, Dict[str, ReaderBookStats]] = {}
        self._seed()

    def _seed(self) -> None:
        meditations = BookRecord(
            book_id="meditations",
            title="Meditations (Selected Excerpts)",
            author="Marcus Aurelius",
            page_count=254,
            source_language="en-IN",
            is_public_domain=True,
            sections=[
                BookSection(
                    section_id="med-1",
                    title="Book II — On Morning Preparation",
                    page_start=1,
                    page_end=14,
                    text=(
                        "Begin each morning by telling thyself: I shall meet with the busybody, "
                        "the ungrateful, arrogant, deceitful, envious, unsocial. All these things "
                        "happen to them by reason of their ignorance of what is good and evil. "
                        "We are made for cooperation, like feet, like hands, like eyelids, like the "
                        "rows of the upper and lower teeth. To act against one another then is contrary "
                        "to nature; and it is acting against one another to be vexed and to turn away."
                    ),
                ),
                BookSection(
                    section_id="med-2",
                    title="Book IV — The Inner Citadel",
                    page_start=15,
                    page_end=32,
                    text=(
                        "Men seek retreats for themselves, houses in the country, sea-shores, and "
                        "mountains. Nowhere either with more quiet or more freedom from trouble does "
                        "a man retire than into his own soul. Constantly then give to thyself this "
                        "retreat, and renew thyself; and let thy principles be brief and fundamental, "
                        "which as soon as thou shalt recur to them, will be sufficient to cleanse the "
                        "soul completely."
                    ),
                ),
            ],
        )

        thirukkural = BookRecord(
            book_id="thirukkural",
            title="Thirukkural — Virtue & Learning",
            author="Thiruvalluvar",
            page_count=133,
            source_language="en-IN",
            is_public_domain=True,
            sections=[
                BookSection(
                    section_id="tk-1",
                    title="Chapter 40 — Learning (Kalvi)",
                    page_start=1,
                    page_end=10,
                    text=(
                        "Learn thoroughly all that should be learned; and after learning, live "
                        "accordingly. Letters and numbers are the two eyes of living beings. "
                        "Learning is the true imperishable wealth; all other possessions are not "
                        "wealth at all. The more one digs into sandy soil, the more water flows; "
                        "the more one learns, the more wisdom grows."
                    ),
                ),
            ],
        )

        atomic_habits_note = BookRecord(
            book_id="art-of-war",
            title="The Art of War (Public Domain)",
            author="Sun Tzu",
            page_count=112,
            source_language="en-IN",
            is_public_domain=True,
            sections=[
                BookSection(
                    section_id="aow-1",
                    title="Chapter III — Attack by Stratagem",
                    page_start=1,
                    page_end=18,
                    text=(
                        "To fight and conquer in all your battles is not supreme excellence; "
                        "supreme excellence consists in breaking the enemy's resistance without fighting. "
                        "If you know the enemy and know yourself, you need not fear the result of a "
                        "hundred battles. If you know yourself but not the enemy, for every victory "
                        "gained you will also suffer a defeat."
                    ),
                ),
            ],
        )

        for book in (meditations, thirukkural, atomic_habits_note):
            self.books[book.book_id] = book

        # Seed a few anonymous demo readers so the podium & table render immediately
        today = date.today().isoformat()
        seed_readers = [
            ("kaveri_reads", "ta-IN", 14, [
                ("meditations", 254, 0.94, 5, 14, 0.93),
                ("thirukkural", 133, 0.96, 4, 14, 0.95),
            ]),
            ("arjun_notes", "hi-IN", 9, [
                ("meditations", 254, 0.88, 4, 9, 0.90),
                ("art-of-war", 112, 0.91, 3, 9, 0.89),
            ]),
            ("zen_owl", "en-IN", 6, [
                ("meditations", 254, 0.84, 3, 6, 0.86),
                ("thirukkural", 133, 0.89, 2, 6, 0.88),
            ]),
            ("page_turner", "en-IN", 3, [
                ("art-of-war", 112, 0.78, 2, 3, 0.82),
            ]),
        ]

        for username, lang, streak, entries in seed_readers:
            avg_acc = sum(e[2] for e in entries) / len(entries)
            total_verified = sum(e[3] for e in entries)
            self.users[username] = UserProfile(
                username=username,
                preferred_language=lang,  # type: ignore[arg-type]
                books_read=len(entries),
                recall_accuracy=round(avg_acc * 100.0, 1),
                streak_days=streak,
                verified_sessions=total_verified,
                last_active_date=today,
            )
            self.reader_book_stats[username] = {}
            for book_id, pages, acc, verified, s_days, conf in entries:
                self.reader_book_stats[username][book_id] = ReaderBookStats(
                    username=username,
                    book_id=book_id,
                    page_count=pages,
                    recall_accuracy=acc,
                    verified_sessions=verified,
                    streak_days=s_days,
                    prism_confidence=conf,
                )

    def get_or_create_user(self, username: str, preferred_language: str = "en-IN") -> UserProfile:
        key = username.strip()
        today = date.today()
        if key not in self.users:
            self.users[key] = UserProfile(
                username=key,
                preferred_language=preferred_language,  # type: ignore[arg-type]
                last_active_date=today.isoformat(),
                streak_days=1,
            )
            self.reader_book_stats.setdefault(key, {})
            return self.users[key]

        user = self.users[key]
        user.preferred_language = preferred_language  # type: ignore[arg-type]
        if user.last_active_date:
            try:
                last_dt = date.fromisoformat(user.last_active_date)
                if last_dt == today - timedelta(days=1):
                    user.streak_days += 1
                elif last_dt < today - timedelta(days=1):
                    user.streak_days = 1
            except ValueError:
                pass
        user.last_active_date = today.isoformat()
        return user

    def update_reader_book_result(
        self,
        username: str,
        book: BookRecord,
        session_accuracy: float,
        verified: bool,
        prism_confidence: float,
    ) -> UserProfile:
        user = self.get_or_create_user(username, self.users.get(username, UserProfile(username=username)).preferred_language)
        user_books = self.reader_book_stats.setdefault(username, {})
        existing: Optional[ReaderBookStats] = user_books.get(book.book_id)

        if existing:
            prev_n = max(1, existing.verified_sessions)
            new_verified = existing.verified_sessions + (1 if verified else 0)
            blended_acc = (existing.recall_accuracy * prev_n + session_accuracy) / (prev_n + 1)
            blended_conf = (existing.prism_confidence * prev_n + prism_confidence) / (prev_n + 1)
        else:
            new_verified = 1 if verified else 0
            blended_acc = session_accuracy
            blended_conf = prism_confidence

        user_books[book.book_id] = ReaderBookStats(
            username=username,
            book_id=book.book_id,
            page_count=book.page_count,
            recall_accuracy=round(blended_acc, 4),
            verified_sessions=new_verified,
            streak_days=user.streak_days,
            prism_confidence=round(blended_conf, 4),
        )

        # Recompute aggregate user profile
        all_stats = list(user_books.values())
        user.books_read = len(all_stats)
        user.verified_sessions = sum(s.verified_sessions for s in all_stats)
        user.recall_accuracy = round(
            (sum(s.recall_accuracy for s in all_stats) / max(1, len(all_stats))) * 100.0,
            1,
        )
        return user


store = ArenaStore()
