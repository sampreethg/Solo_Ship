-- Solo_Ship / ShelfMind — Supabase (PostgreSQL) Schema
-- Run this entire file in Supabase Dashboard -> SQL Editor -> New Query.
-- RLS is enabled on every table so direct anon/client access is blocked by default.
-- Only your FastAPI backend (using DATABASE_URL / service_role) should read/write.

-- 1. Anonymous-handle accounts (username + password only; no PII)
CREATE TABLE IF NOT EXISTS users (
    id                UUID PRIMARY KEY,
    username          VARCHAR(32) UNIQUE NOT NULL,
    password_hash     TEXT NOT NULL,              -- Argon2id / scrypt / bcrypt hash
    recovery_code_hash TEXT,                      -- Hashed one-time zero-PII recovery code
    token_version     INT NOT NULL DEFAULT 1,
    preferred_lang    VARCHAR(12) NOT NULL DEFAULT 'en',
    theme_pref        VARCHAR(10) NOT NULL DEFAULT 'light',
    streak_days       INT NOT NULL DEFAULT 0,
    best_streak_days  INT NOT NULL DEFAULT 0,
    last_read_date    DATE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Books (public-domain / sample / uploaded)
CREATE TABLE IF NOT EXISTS books (
    id                UUID PRIMARY KEY,
    title             TEXT NOT NULL,
    author            TEXT,
    license_tag       VARCHAR(32) NOT NULL DEFAULT 'public_domain',
    total_pages       INT NOT NULL CHECK (total_pages > 0),
    total_chapters    INT NOT NULL CHECK (total_chapters > 0),
    scale_factor      NUMERIC(6,4) NOT NULL DEFAULT 1.0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Extracted sections (Document AI output)
CREATE TABLE IF NOT EXISTS book_sections (
    id                UUID PRIMARY KEY,
    book_id           UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    chapter_num       INT NOT NULL,
    section_idx       INT NOT NULL,
    page_start        INT NOT NULL,
    page_end          INT NOT NULL,
    source_text       TEXT NOT NULL,
    UNIQUE (book_id, chapter_num, section_idx)
);

-- 4. Per-user, per-book progress, test mark & range
CREATE TABLE IF NOT EXISTS user_book_progress (
    id                UUID PRIMARY KEY,
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id           UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    pages_read        INT NOT NULL DEFAULT 0 CHECK (pages_read >= 0),
    chapters_done     INT NOT NULL DEFAULT 0 CHECK (chapters_done >= 0),
    test_mark         NUMERIC(5,2) NOT NULL DEFAULT 0.0,
    tests_taken       INT NOT NULL DEFAULT 0,
    book_score        NUMERIC(8,2) NOT NULL DEFAULT 0.0,
    weighted_score    NUMERIC(8,2) NOT NULL DEFAULT 0.0,
    rank_position     INT,
    percentile_rank   NUMERIC(5,2),
    rank_range        VARCHAR(24) NOT NULL DEFAULT 'unranked',
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, book_id)
);

-- 5. Recall quiz questions & graded attempts
CREATE TABLE IF NOT EXISTS recall_questions (
    id                UUID PRIMARY KEY,
    section_id        UUID NOT NULL REFERENCES book_sections(id) ON DELETE CASCADE,
    prompt            TEXT NOT NULL,
    expected_points   JSONB NOT NULL,
    citation_ref      TEXT NOT NULL,
    difficulty_prism  NUMERIC(4,3)
);

CREATE TABLE IF NOT EXISTS recall_attempts (
    id                UUID PRIMARY KEY,
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id       UUID NOT NULL REFERENCES recall_questions(id) ON DELETE CASCADE,
    user_answer       TEXT NOT NULL,
    score_pct         NUMERIC(5,2) NOT NULL,
    prism_confidence  NUMERIC(4,3),
    feedback          TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Lazy narration cache (avoids re-paying for Bulbul/translation)
CREATE TABLE IF NOT EXISTS narration_cache (
    id                UUID PRIMARY KEY,
    section_id        UUID NOT NULL REFERENCES book_sections(id) ON DELETE CASCADE,
    target_lang       VARCHAR(12) NOT NULL,
    translated_text   TEXT NOT NULL,
    audio_uri         TEXT NOT NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (section_id, target_lang)
);

-- 7. Overall user snapshot (fast top-bar & podium reads)
CREATE TABLE IF NOT EXISTS user_overall_stats (
    user_id           UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    books_completed   INT NOT NULL DEFAULT 0,
    total_pages_read  INT NOT NULL DEFAULT 0,
    avg_test_mark     NUMERIC(5,2) NOT NULL DEFAULT 0.0,
    overall_score     NUMERIC(9,2) NOT NULL DEFAULT 0.0,
    overall_range     VARCHAR(24) NOT NULL DEFAULT 'starter',
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_users_lower_username ON users (lower(username));
CREATE INDEX IF NOT EXISTS idx_books_lower_title ON books (lower(title));
CREATE INDEX IF NOT EXISTS idx_sections_book ON book_sections (book_id, chapter_num, section_idx);
CREATE INDEX IF NOT EXISTS idx_progress_user_id ON user_book_progress (user_id);
CREATE INDEX IF NOT EXISTS idx_progress_book_score ON user_book_progress (book_id, book_score DESC);
CREATE INDEX IF NOT EXISTS idx_overall_score ON user_overall_stats (overall_score DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_user_time ON recall_attempts (user_id, created_at DESC);

-- Security: Enable Row Level Security (RLS) on every table
-- With no public policies defined, Supabase anon/public keys cannot read or write any data.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE books ENABLE ROW LEVEL SECURITY;
ALTER TABLE book_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_book_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE recall_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE recall_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE narration_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_overall_stats ENABLE ROW LEVEL SECURITY;

-- 8. Private Reading Rooms (invite link + owner approval; zero PII stored)
CREATE TABLE IF NOT EXISTS reading_rooms (
    id                UUID PRIMARY KEY,
    name              VARCHAR(64) NOT NULL,
    owner_user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invite_code       VARCHAR(32) UNIQUE NOT NULL,
    book_id           UUID REFERENCES books(id) ON DELETE SET NULL,
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS room_members (
    id                UUID PRIMARY KEY,
    room_id           UUID NOT NULL REFERENCES reading_rooms(id) ON DELETE CASCADE,
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role              VARCHAR(16) NOT NULL DEFAULT 'member',   -- 'owner' | 'member'
    status            VARCHAR(16) NOT NULL DEFAULT 'pending',  -- 'pending' | 'accepted' | 'rejected'
    requested_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_at       TIMESTAMPTZ,
    UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_rooms_invite_code ON reading_rooms (invite_code);
CREATE INDEX IF NOT EXISTS idx_rooms_active_created ON reading_rooms (is_active, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_room_members_status ON room_members (room_id, status);
CREATE INDEX IF NOT EXISTS idx_room_members_user_status ON room_members (user_id, status);
CREATE INDEX IF NOT EXISTS idx_room_members_room_requested ON room_members (room_id, requested_at ASC);

ALTER TABLE reading_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE room_members ENABLE ROW LEVEL SECURITY;
