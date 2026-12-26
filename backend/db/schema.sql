-- Solo_Ship Database Schema (PostgreSQL / SQLite compatible concepts)
-- 1. Anonymous-handle accounts (username + password only; no PII)
CREATE TABLE IF NOT EXISTS users (
    id                UUID PRIMARY KEY,
    username          VARCHAR(32) UNIQUE NOT NULL,
    password_hash     TEXT NOT NULL,              -- Argon2id or bcrypt hash
    token_version     INT NOT NULL DEFAULT 1,
    preferred_lang    VARCHAR(12) NOT NULL DEFAULT 'en', -- e.g. 'en', 'ta', 'hi'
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
    scale_factor      NUMERIC(6,4) NOT NULL DEFAULT 1.0, -- server-side weight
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
    test_mark         NUMERIC(5,2) NOT NULL DEFAULT 0.0, -- latest/best recall % (0-100)
    tests_taken       INT NOT NULL DEFAULT 0,
    book_score        NUMERIC(8,2) NOT NULL DEFAULT 0.0, -- per-book leaderboard score
    weighted_score    NUMERIC(8,2) NOT NULL DEFAULT 0.0, -- scale-adjusted overall score
    rank_position     INT,
    percentile_rank   NUMERIC(5,2),
    rank_range        VARCHAR(24) NOT NULL DEFAULT 'unranked', -- 'top_3', 'top_10', 'mid', 'starter'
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
