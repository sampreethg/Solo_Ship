# ShelfMind (Solo_Ship) — Build Log

**Hackathon:** Sarvam Year-End Hackathon (Resolution 01: Read More Books)  
**Date:** December 26, 2026

---

## Day-1 Milestones

### 1. Backend Scaffolding (FastAPI)
- Created modular FastAPI app under `backend/` (`main.py`, `config.py`, `models.py`, `store.py`).
- Added server-side scoring engine (`backend/services/scoring.py`) with `ReaderBookStats`, `book_scale_factor`, `per_book_score`, and `overall_leaderboard`.
- Added Sarvam AI service clients with clean dev fallback when `SARVAM_API_KEY` is absent:
  - `backend/services/document_ai.py` — chapter/section extraction (PDF + text)
  - `backend/services/llm_recall.py` — Sarvam 105B grounded recall questions & citation grading
  - `backend/services/audio_narrator.py` — lazy section-level translation + Bulbul narration with `audio_cache/` caching
  - `backend/services/prism_router.py` — Sarvam Prism calibrated confidence checks
- Added arena API routes (`backend/routes/arena.py`):
  - `POST /api/session`, `GET /api/books`, `POST /api/books/ingest`, `POST /api/books/ingest/pdf`
  - `POST /api/recall/generate`, `POST /api/recall/submit`
  - `GET /api/leaderboards/book/{book_id}`, `GET /api/leaderboards/overall`
  - `POST /api/narrate`
- Verified all backend modules with `python -m py_compile`.

### 2. Database Schema & Auth
- Saved full 7-table PostgreSQL reference schema in `backend/db/schema.sql`.
- Added SQLite bootstrap layer in `backend/db/database.py` (`init_db()` on FastAPI startup).
- Added zero-PII authentication router (`backend/routes/auth.py`):
  - `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
  - Uses salted `scrypt` password hashing + signed HttpOnly cookie / Bearer token support.

### 3. Frontend (Next.js + Tailwind CSS)
- Built 6 cohesive App Router pages + `/login`:
  - `/` (Home), `/library` (My Library), `/arena` (Recall Arena), `/leaderboards` (Leaderboards), `/badges` (Badges), `/settings` (Settings), `/login` (Login/Register).
- Added `lucide-react` icons and `framer-motion` subtle page/card transitions.
- Styled in **Minimal Monochrome & Indigo** palette (charcoal `#18181B → #0F0F12` sidebar, crisp white canvas, muted slate borders, indigo `#4F46E5` accents).
- Rebranded UI from `Solo_Ship` to **ShelfMind** with custom SVG logo (`ShelfMindLogo.tsx`).
- Wired **Login / Register** and **Log out** controls into the sidebar.

### 4. Local Servers
- FastAPI backend: `http://localhost:8000` (`/docs`)
- Next.js frontend: `http://localhost:3000`
