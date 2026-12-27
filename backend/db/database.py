"""SQLite database bootstrap implementing all 7 Solo_Ship tables."""

from __future__ import annotations

import os
import sqlite3
from pathlib import Path

_DEFAULT_DB_PATH = (
    "/tmp/solo_ship.db"
    if os.getenv("VERCEL")
    else str(Path(__file__).resolve().parent / "solo_ship.db")
)
DB_PATH = Path(os.getenv("SOLO_SHIP_DB_PATH", _DEFAULT_DB_PATH))

SQLITE_SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id                TEXT PRIMARY KEY,
    username          TEXT UNIQUE NOT NULL,
    password_hash     TEXT NOT NULL,
    token_version     INTEGER NOT NULL DEFAULT 1,
    preferred_lang    TEXT NOT NULL DEFAULT 'en',
    theme_pref        TEXT NOT NULL DEFAULT 'light',
    streak_days       INTEGER NOT NULL DEFAULT 0,
    best_streak_days  INTEGER NOT NULL DEFAULT 0,
    last_read_date    TEXT,
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS books (
    id                TEXT PRIMARY KEY,
    title             TEXT NOT NULL,
    author            TEXT,
    license_tag       TEXT NOT NULL DEFAULT 'public_domain',
    total_pages       INTEGER NOT NULL CHECK (total_pages > 0),
    total_chapters    INTEGER NOT NULL CHECK (total_chapters > 0),
    scale_factor      REAL NOT NULL DEFAULT 1.0,
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS book_sections (
    id                TEXT PRIMARY KEY,
    book_id           TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    chapter_num       INTEGER NOT NULL,
    section_idx       INTEGER NOT NULL,
    page_start        INTEGER NOT NULL,
    page_end          INTEGER NOT NULL,
    source_text       TEXT NOT NULL,
    UNIQUE (book_id, chapter_num, section_idx)
);

CREATE TABLE IF NOT EXISTS user_book_progress (
    id                TEXT PRIMARY KEY,
    user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id           TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    pages_read        INTEGER NOT NULL DEFAULT 0 CHECK (pages_read >= 0),
    chapters_done     INTEGER NOT NULL DEFAULT 0 CHECK (chapters_done >= 0),
    test_mark         REAL NOT NULL DEFAULT 0.0,
    tests_taken       INTEGER NOT NULL DEFAULT 0,
    book_score        REAL NOT NULL DEFAULT 0.0,
    weighted_score    REAL NOT NULL DEFAULT 0.0,
    rank_position     INTEGER,
    percentile_rank   REAL,
    rank_range        TEXT NOT NULL DEFAULT 'unranked',
    updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS recall_questions (
    id                TEXT PRIMARY KEY,
    section_id        TEXT NOT NULL REFERENCES book_sections(id) ON DELETE CASCADE,
    prompt            TEXT NOT NULL,
    expected_points   TEXT NOT NULL,
    citation_ref      TEXT NOT NULL,
    difficulty_prism  REAL
);

CREATE TABLE IF NOT EXISTS recall_attempts (
    id                TEXT PRIMARY KEY,
    user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id       TEXT NOT NULL REFERENCES recall_questions(id) ON DELETE CASCADE,
    user_answer       TEXT NOT NULL,
    score_pct         REAL NOT NULL,
    prism_confidence  REAL,
    feedback          TEXT,
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS narration_cache (
    id                TEXT PRIMARY KEY,
    section_id        TEXT NOT NULL REFERENCES book_sections(id) ON DELETE CASCADE,
    target_lang       TEXT NOT NULL,
    translated_text   TEXT NOT NULL,
    audio_uri         TEXT NOT NULL,
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (section_id, target_lang)
);

CREATE TABLE IF NOT EXISTS user_overall_stats (
    user_id           TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    books_completed   INTEGER NOT NULL DEFAULT 0,
    total_pages_read  INTEGER NOT NULL DEFAULT 0,
    avg_test_mark     REAL NOT NULL DEFAULT 0.0,
    overall_score     REAL NOT NULL DEFAULT 0.0,
    overall_range     TEXT NOT NULL DEFAULT 'starter',
    updated_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reading_rooms (
    id                TEXT PRIMARY KEY,
    name              TEXT NOT NULL,
    owner_user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invite_code       TEXT UNIQUE NOT NULL,
    book_id           TEXT REFERENCES books(id) ON DELETE SET NULL,
    is_active         INTEGER NOT NULL DEFAULT 1,
    created_at        TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS room_members (
    id                TEXT PRIMARY KEY,
    room_id           TEXT NOT NULL REFERENCES reading_rooms(id) ON DELETE CASCADE,
    user_id           TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role              TEXT NOT NULL DEFAULT 'member',
    status            TEXT NOT NULL DEFAULT 'pending',
    requested_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    approved_at       TEXT,
    UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_rooms_invite_code ON reading_rooms (invite_code);
CREATE INDEX IF NOT EXISTS idx_room_members_status ON room_members (room_id, status);
"""


def get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(SQLITE_SCHEMA)
        conn.commit()
