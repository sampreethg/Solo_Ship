# ShelfMind (`Solo_Ship`)

**Read, Recall, Rise.** An anonymous reading and active-recall platform built for the **Sarvam Year-End Hackathon** (**Resolution 01: Read More Books**).

[![Frontend](https://img.shields.io/badge/Frontend-Next.js_14-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org/)
[![Backend](https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Database](https://img.shields.io/badge/Database-Supabase_Postgres-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![AI](https://img.shields.io/badge/AI-Sarvam_AI_(6_Models)-6366F1?style=flat-square)](https://www.sarvam.ai/)
[![Auth](https://img.shields.io/badge/Privacy-Zero_PII-18181B?style=flat-square)](#security--privacy)
[![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)

> Most reading trackers count pages turned. ShelfMind verifies what actually stuck through distraction-free fullscreen reading, multilingual audio narration across all 11 Sarvam AI languages, instant context-aware word definitions, voice-enabled active recall, and scale-aware leaderboards — with no email address, phone number, or social login required.

---

## Table of Contents

- [1. What It Does](#1-what-it-does)
- [2. How to Run It](#2-how-to-run-it)
- [3. Sarvam AI Products Used](#3-sarvam-ai-products-used)
- [System Architecture](#system-architecture)
- [Repository Structure](#repository-structure)
- [API Overview](#api-overview)
- [Security & Privacy](#security--privacy)
- [Performance & Reliability](#performance--reliability)
- [Deployment](#deployment)
- [Testing & Quality Checks](#testing--quality-checks)
- [Notes](#notes)
- [License](#license)

---

## 1. What It Does

ShelfMind turns passive reading into a repeatable **Read → Recall → Rise** loop:

| Capability | Description |
| --- | --- |
| **Zero-PII Anonymous Accounts** | Username and password only. Includes a one-time recovery code (`SM-XXXX-XXXX-XXXX`) for password resets, `logout-all` session revocation, and a one-click **`Try as Hackathon Judge`** demo login (`@hackathon_judge`). |
| **Fullscreen Page-Curl Reader** | Click **Start Reading** on desktop or mobile to open a responsive fullscreen spread powered by `page-flip`, with font scaling, light/dark theme switching, keyboard (`Esc`) navigation, and on-demand section loading. |
| **Instant Word-Meaning Lookup** | Double-click, copy (`Ctrl+C`), or long-press any word/phrase (1–4 words) inside a passage to open a context-aware definition, translated meaning in your chosen language, example sentence, and synonyms. |
| **Public-Domain Library + PDF Upload** | Ships with 5 Project Gutenberg classics (*Meditations*, *The Art of War*, *The Prince*, *Siddhartha*, *As a Man Thinketh*). Upload any PDF (up to 10 MB) to extract structured chapters via Sarvam Document AI; the raw PDF is discarded after extraction. |
| **Multilingual Audio Narration** | Lazy section-level narration in **all 11 Sarvam AI languages** using **Bulbul v3** and **Mayura** translation. Generated audio is cached privately in Supabase Storage and served via 300-second signed URLs. |
| **Voice Active Recall** | Tap **Speak Answer** in **Arena** or the **Active Recall** tab to respond in your own language via **Saaras V4**. Spoken answers are translated to English and graded semantically against exact passage excerpts by **Sarvam 105B** and **Sarvam Prism**. |
| **Private Reading Rooms** | Create invite-only rooms, share an invite link or code, approve or reject pending join requests optimistically, and view a room-scoped leaderboard. |
| **Scale-Aware Leaderboards** | Database-backed **Per-Book** and **Overall** leaderboards. All registered readers appear on Overall; the Top-3 podium highlights scored leaders. Scoring balances recall quality, depth, consistency, and book length so short essays cannot out-grind longer classics. |
| **Persistent Daily Streaks** | `streak_days`, `best_streak_days`, and `last_read_date` are persisted in Postgres/SQLite and survive restarts and serverless cold starts. |
| **Multi-Engine & AI-Search SEO** | Includes `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, static `og-image.png`, Schema.org JSON-LD (`WebSite`, `Organization`, `SoftwareApplication`, `HowTo`, `ItemList`, `FAQPage`), `/llms.txt`, `/llms-full.txt`, and an IndexNow submission script (`frontend/scripts/submit-indexnow.mjs`). |

### Included Public-Domain Classics

| Title | Author | Cover Asset |
| --- | --- | --- |
| *Meditations* | Marcus Aurelius | `frontend/public/covers/meditations.png` |
| *The Art of War* | Sun Tzu | `frontend/public/covers/the-art-of-war.png` |
| *The Prince* | Niccolò Machiavelli | `frontend/public/covers/the-prince.png` |
| *Siddhartha* | Hermann Hesse | `frontend/public/covers/siddhartha.png` |
| *As a Man Thinketh* | James Allen | `frontend/public/covers/as-a-man-thinketh.png` |

---

## 2. How to Run It

### Prerequisites

- **Python** 3.12+
- **Node.js** 18+ and `npm`
- **Sarvam AI API key** (optional for local offline fallback; required for live narration, translation, voice recall, and LLM grading)
- **Supabase Postgres database** (optional for local dev; automatically falls back to local SQLite when `DATABASE_URL` is blank)

### Quickstart (Local Development)

#### 1. Backend (FastAPI)

```powershell
# From the repository root
copy backend\.env.example backend\.env
# Edit backend\.env and add SARVAM_API_KEY (and DATABASE_URL / SUPABASE_* if using Supabase)

pip install -r backend\requirements.txt
python -m uvicorn backend.main:app --reload --port 8000
```

Health check: `http://localhost:8000/health`

#### 2. Frontend (Next.js 14)

Open a second terminal:

```powershell
cd frontend
npm install

# Create frontend/.env.local with:
# NEXT_PUBLIC_API_BASE_URL=http://localhost:8000

npm run dev
```

App URL: `http://localhost:3000`

#### 3. Instant Demo Access (Live or Local)

Open `/login` and click **Try as Hackathon Judge** to sign in immediately as `@hackathon_judge` without registering or typing credentials.

### Option B: Run with Docker (One Command)

If you have Docker Desktop / Docker Engine installed:

```bash
# Optional: create backend/.env from backend/.env.example for live Sarvam AI & Supabase
cp backend/.env.example backend/.env

# Build and start both backend (port 8000) and frontend (port 3000)
docker compose up --build
```

- **Frontend:** `http://localhost:3000`
- **Backend health check:** `http://localhost:8000/health`
- Local SQLite data and cached audio persist in the `shelfmind_data` Docker volume.
- Stop with `docker compose down`.

### Environment Variables

#### Backend (`backend/.env` or Vercel Backend Service)

| Variable | Required | Purpose |
| --- | --- | --- |
| `SARVAM_API_KEY` | For live AI | Authenticates calls to Sarvam 105B, Bulbul v3, Mayura, Saaras V4, Prism, and Document AI. |
| `SARVAM_API_BASE_URL` | Optional | Defaults to `https://api.sarvam.ai`. |
| `SARVAM_LLM_MODEL` | Optional | Defaults to `sarvam-105b`. |
| `SARVAM_PRISM_MODEL` | Optional | Defaults to `sarvam-prism`. |
| `SARVAM_TTS_MODEL` | Optional | Defaults to `bulbul:v3` (legacy `bulbul:v2` values auto-upgrade to `bulbul:v3`). |
| `SOLO_SHIP_SESSION_SECRET` | Yes (prod) | High-entropy random secret used to sign `HttpOnly` session cookies. |
| `DATABASE_URL` | For Postgres | Supabase **Session Pooler** URI (`sslmode=require`). Blank falls back to local SQLite. |
| `SUPABASE_URL` | For audio storage | Supabase project URL for private Storage uploads/signed URLs. |
| `SUPABASE_SERVICE_ROLE_KEY` | For audio storage | Server-side key for private bucket access. **Never expose in frontend code.** |
| `SUPABASE_AUDIO_BUCKET` | Optional | Defaults to `narration-audio`. |
| `AUDIO_CACHE_DIR` | Optional | Local fallback cache directory (`audio_cache`; `/tmp/audio_cache` on Vercel). |
| `ALLOWED_ORIGINS` | Optional | Comma-separated CORS allowlist (defaults to localhost origins; wildcard `*` rejected). |
| `DEMO_LOGIN_ENABLED` | Optional | Defaults to `1`. Set to `0` to disable the one-click `@hackathon_judge` endpoint. |

#### Frontend (`frontend/.env.local` or Vercel Frontend Service)

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Local dev only | `http://localhost:8000` when running standalone servers. Leave unset on Vercel Services (same-origin rewrite). |
| `NEXT_PUBLIC_SITE_URL` | Optional | Canonical production URL for SEO metadata, sitemap, and JSON-LD. |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Optional | Google Search Console verification meta tag. |
| `NEXT_PUBLIC_BING_SITE_VERIFICATION` | Optional | Bing Webmaster Tools verification meta tag (`msvalidate.01`). |
| `NEXT_PUBLIC_YANDEX_SITE_VERIFICATION` | Optional | Yandex Webmaster verification meta tag. |
| `NEXT_PUBLIC_BAIDU_SITE_VERIFICATION` | Optional | Baidu Search Resource Platform verification meta tag. |

---

## 3. Sarvam AI Products Used

ShelfMind integrates **6 Sarvam AI products/models** across the reading, listening, dictionary, recall, and ingestion pipelines:

| Product | Model / Engine | Implementation | Role in ShelfMind |
| --- | --- | --- | --- |
| **Sarvam 105B** | `sarvam-105b` | `backend/services/llm_recall.py`, `backend/services/dictionary.py` | Generates grounded recall questions, semantically grades answers with exact excerpt citations, and provides context-aware word definitions. |
| **Bulbul TTS** | `bulbul:v3` | `backend/services/audio_narrator.py` | Synthesizes lazy section-level audio narration across all 11 Sarvam AI languages (speaker `priya`), cached privately with 300s signed URLs. |
| **Mayura & Sarvam-Translate** | `mayura:v1`, `sarvam-translate:v1` | `backend/services/audio_narrator.py`, `backend/services/voice_recall.py` | Translates book passages for narration, definitions into the reader's language, and spoken recall transcripts into English for grading. |
| **Saaras V4** | `saaras:v4` | `backend/services/voice_recall.py` | Transcribes microphone speech so readers can answer recall questions in their own language. |
| **Sarvam Prism** | `sarvam-prism` | `backend/services/prism_router.py` | Calibrates difficulty and confidence checks on submitted recall answers. |
| **Document AI** | Document Intelligence | `backend/services/document_ai.py` | Extracts structured chapters and sections from uploaded PDFs in **My Library → Upload PDF**. |

### Supported Languages (All 11 Sarvam AI Languages)

| Language | BCP-47 Code | Language | BCP-47 Code | Language | BCP-47 Code |
| --- | --- | --- | --- | --- | --- |
| English | `en-IN` | Telugu | `te-IN` | Gujarati | `gu-IN` |
| Hindi | `hi-IN` | Kannada | `kn-IN` | Punjabi | `pa-IN` |
| Bengali | `bn-IN` | Malayalam | `ml-IN` | Odia | `od-IN` |
| Tamil | `ta-IN` | Marathi | `mr-IN` | | |

---

## System Architecture

```mermaid
flowchart LR
    U["Reader (Desktop / Mobile)"] --> V["Vercel Services (Single Origin)"]
    V -->|"/*"| FE["Next.js 14 Frontend (App Router)"]
    V -->|"/api/*"| BE["FastAPI Backend (Python 3.12)"]

    BE --> DB[("Supabase PostgreSQL\n(RLS Enabled) / SQLite")]
    BE --> ST[("Supabase Private Storage\n(narration-audio, 300s signed URLs)")]

    BE --> S1["Sarvam 105B\n(Recall + Dictionary)"]
    BE --> S2["Bulbul v3\n(Audio Narration)"]
    BE --> S3["Mayura / Translate\n(11 Languages)"]
    BE --> S4["Saaras V4\n(Voice Recall STT)"]
    BE --> S5["Sarvam Prism\n(Confidence Calibration)"]
    BE --> S6["Document AI\n(PDF Extraction)"]
```

- **Same-origin deployment:** `vercel.json` routes `/api/*` directly to the FastAPI `backend` service and `/*` to the Next.js `frontend` service, keeping cookies strictly same-origin (`SameSite=Strict`).
- **On-demand loading:** Book lists return lightweight metadata (`include_text=false`), and individual sections are fetched only when opened.
- **Graceful fallbacks:** Local SQLite fallback when `DATABASE_URL` is absent; free public dictionary fallback if the live LLM lookup fails; deterministic keyword/excerpt fallback when offline.

---

## Repository Structure

```text
Solo_Ship/
├── vercel.json                       # Vercel Services routing (frontend + backend)
├── docker-compose.yml                # One-command local Docker setup
├── .dockerignore                     # Excludes secrets, caches & build artifacts from images
├── LICENSE                           # MIT License
├── README.md
├── backend/
│   ├── Dockerfile                    # Production FastAPI container (Python 3.12-slim)
│   ├── main.py                       # FastAPI app, security headers, rate limiting, CORS
│   ├── config.py                     # Environment config & Vercel /tmp path guards
│   ├── models.py                     # Pydantic request/response schemas & 11-language literals
│   ├── store.py                      # Catalog loader, cold-start hydration, streak persistence
│   ├── requirements.txt
│   ├── .env.example
│   ├── books/                        # 5 Project Gutenberg public-domain classics (.txt)
│   ├── db/
│   │   ├── database.py               # Postgres (psycopg) + SQLite compatibility layer
│   │   ├── schema.sql                # 10-table Supabase schema, indexes, and RLS policies
│   │   └── seed_books.py             # CLI book seeding utility
│   ├── routes/
│   │   ├── auth.py                   # Zero-PII auth, recovery codes, demo judge login, CSRF
│   │   ├── arena.py                  # Books, sections, PDF ingest, narration, recall, dictionary, leaderboards
│   │   └── rooms.py                  # Private rooms, invites, approval workflow, room leaderboards
│   ├── services/
│   │   ├── llm_recall.py             # Sarvam 105B question generation & cited grading
│   │   ├── audio_narrator.py         # Bulbul v3 TTS + Mayura translation + Supabase Storage cache
│   │   ├── voice_recall.py           # Saaras V4 STT + translation to English
│   │   ├── dictionary.py             # Context-aware word lookup + dictionary fallback + LRU cache
│   │   ├── prism_router.py           # Sarvam Prism confidence calibration
│   │   ├── document_ai.py            # PDF chapter extraction (raw PDF discarded)
│   │   └── scoring.py                # Server-side scale-aware leaderboard calibration
│   └── tests/
│       ├── test_app.py               # Functional, streak, leaderboard, demo, dictionary tests
│       └── test_security_and_flows.py# Auth, CSRF, rate-limit, isolation, cold-start tests
└── frontend/
    ├── Dockerfile                    # Multi-stage Next.js 14 container (Node 20-alpine)
    ├── next.config.mjs               # Security headers, cache headers, source maps disabled
    ├── public/                       # Logo, cover art, hero video, OG image, llms.txt, llms-full.txt
    ├── scripts/submit-indexnow.mjs   # IndexNow URL submission script
    ├── e2e/solo_ship.spec.ts         # Playwright end-to-end user journeys
    └── src/
        ├── app/                      # App Router pages (/, /login, /library, /arena, /rooms, /leaderboards, /badges, /settings, /welcome)
        │   ├── robots.ts             # Crawler directives (traditional + AI search engines)
        │   ├── sitemap.ts            # XML sitemap
        │   ├── manifest.ts           # Web app manifest
        │   └── loading.tsx           # Route-level ambient edge glow
        ├── components/               # AppShell, BookPageCurl, WordMeaningPopover, LeaderboardPanel, MicRecallButton, PublicHome, etc.
        ├── lib/                      # api.ts (typed client + caches), seo.ts (metadata + JSON-LD)
        └── types/                    # Type declarations (page-flip.d.ts)
```

---

## API Overview

All mutating `/api/*` endpoints enforce CSRF `Origin` validation and sliding-window rate limits (120 req/min general; 20 req/min on AI endpoints).

| Area | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| **Health** | `GET /health` | Public | Service status and live Sarvam key indicator. |
| **Auth** | `POST /api/auth/register` | Public | Create anonymous account and issue one-time recovery code. |
| **Auth** | `POST /api/auth/login` | Public | Authenticate with username + password (`HttpOnly` cookie). |
| **Auth** | `POST /api/auth/demo` | Public | One-click `@hackathon_judge` demo login (no client password). |
| **Auth** | `POST /api/auth/reset-password` | Public | Reset password via one-time recovery code and rotate `token_version`. |
| **Auth** | `POST /api/auth/logout` · `POST /api/auth/logout-all` | Auth | Clear cookie or revoke all active sessions via `token_version`. |
| **Auth** | `GET /api/auth/me` · `PATCH /api/auth/preferences` | Auth | Fetch profile and persist language/theme preferences. |
| **Books** | `GET /api/books?include_text=false` | Optional | Lightweight catalog metadata + owner-scoped uploaded books. |
| **Books** | `GET /api/books/{book_id}/sections/{section_id}` | Optional | On-demand single-section delivery. |
| **Books** | `POST /api/books/ingest` · `POST /api/books/ingest/pdf` | Auth | Ingest text or PDF (max 10 MB, `%PDF-` header validated). |
| **Reader** | `POST /api/narrate` | Auth | Translate and synthesize a single section with private signed-URL caching. |
| **Reader** | `POST /api/dictionary/define` | Auth | Context-aware word meaning lookup across all 11 languages. |
| **Recall** | `POST /api/recall/generate` | Auth | Generate grounded active-recall questions (`easy` / `medium` / `hard`). |
| **Recall** | `POST /api/recall/transcribe` | Auth | Transcribe spoken recall answer (Saaras V4) and translate to English. |
| **Recall** | `POST /api/recall/submit` | Auth | Grade answers, update progress/streaks, and invalidate leaderboard cache. |
| **Rankings** | `GET /api/leaderboards/overall` | Auth | Scale-aware overall ranking (includes all registered readers). |
| **Rankings** | `GET /api/leaderboards/book/{book_id}` | Auth | Per-book ranking for scored readers. |
| **Rooms** | `GET /api/rooms` · `POST /api/rooms` | Auth | List rooms (pre-aggregated counts) and create private rooms. |
| **Rooms** | `GET /api/rooms/invite/{code}` | Public | Preview private room invite metadata. |
| **Rooms** | `POST /api/rooms/invite/{code}/request` | Auth | Request to join a room (owner approval required). |
| **Rooms** | `GET /api/rooms/{room_id}/members` · `POST .../respond` | Auth | View members and accept/reject pending requests. |
| **Rooms** | `GET /api/rooms/{room_id}/leaderboard` | Auth | Room-scoped ranking for accepted members only. |

---

## Security & Privacy

- **Zero-PII identity model:** No email, phone number, or third-party OAuth tokens are collected or stored.
- **Password & session hardening:** Hardened `scrypt` hashing, brute-force lockout (5 attempts / 10 min), constant-time dummy hash check against username enumeration, `HttpOnly` + `SameSite=Strict` + `Secure` (production) cookies, and `token_version` revocation.
- **SQL injection protection:** 100% parameterized queries across both PostgreSQL (`%s`) and SQLite (`?`) — zero string-interpolated SQL.
- **API & browser hardening:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cache-Control: private, no-store` on `/api/*`, `poweredByHeader: false`, and `productionBrowserSourceMaps: false`. FastAPI OpenAPI docs (`/docs`, `/redoc`, `/openapi.json`) are disabled in production.
- **Database & storage isolation:** Row Level Security (RLS) is enabled on all 10 Supabase tables. Narration WAV files reside in a private bucket served only via short-lived (300s) signed URLs. Raw uploaded PDFs are discarded immediately after chapter extraction.
- **Demo account safety:** `@hackathon_judge` is created server-side with a random 32-byte `scrypt`-hashed password that is never sent to or hardcoded in the browser.

---

## Performance & Reliability

- **No N+1 queries:** `list_my_rooms()` uses a single pre-aggregated `LEFT JOIN (... GROUP BY room_id)` for member and pending counts; `_load_leaderboard_snapshot()` reads progress and users in one DB connection.
- **Targeted indexing:** Indexes in `backend/db/schema.sql` and `backend/db/database.py` cover `lower(username)`, `lower(title)`, `user_book_progress(user_id)`, `user_book_progress(book_id, book_score DESC)`, `user_overall_stats(overall_score DESC)`, `recall_attempts(user_id, created_at DESC)`, `reading_rooms(is_active, created_at DESC)`, and `room_members` lookup paths.
- **Layered caching:** 15s backend TTL cache on leaderboard snapshots (invalidated on registration/recall submit), 500-entry dictionary meaning cache, client-side `listBooks()` / `getBookSection()` / `defineWord()` caches, and long-lived immutable `Cache-Control` headers for `/covers/*`.
- **Responsive UX:** Lazy-loaded cover art (`loading="lazy"`, `decoding="async"`), optimistic room member approvals with automatic rollback on failure, GPU-composited Framer Motion animations, `prefers-reduced-motion` support, and ambient loading edge glow.

---

## Deployment

ShelfMind is deployed as a unified **Vercel Services** project (`vercel.json`):

1. Push to `main` (connected to Vercel).
2. Configure backend environment variables in Vercel (at minimum `SARVAM_API_KEY`, `SOLO_SHIP_SESSION_SECRET`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
   - **Important for Supabase:** Use the **Session Pooler** URI (IPv4-compatible, port `5432`) with `?sslmode=require` — the direct `db.<ref>.supabase.co` host is IPv6-only on free tier and fails from serverless environments.
3. Run `backend/db/schema.sql` in the **Supabase SQL Editor** (includes all tables, performance indexes, and RLS policies).
4. *(Optional)* Set `NEXT_PUBLIC_SITE_URL` and search-engine verification env vars on the frontend service for production SEO verification, then run `node frontend/scripts/submit-indexnow.mjs` to ping IndexNow-participating engines.

---

## Testing & Quality Checks

```powershell
# Backend functional, streak, leaderboard, demo, dictionary & security tests (20 tests)
python -m pytest backend\tests\test_app.py backend\tests\test_security_and_flows.py -v

# Frontend TypeScript check & production build (16 routes)
cd frontend
npx tsc --noEmit
npm run build

# End-to-end Playwright suite (requires local backend + frontend running)
npx playwright test
```

---

## Notes

- Exact leaderboard calibration constants and weighting curves intentionally remain server-side in `backend/services/scoring.py` and are not duplicated in public documentation.
- Public-domain book texts in `backend/books/` are sourced from [Project Gutenberg](https://www.gutenberg.org/).

## License

This project's source code is licensed under the [MIT License](LICENSE). Public-domain book texts remain in the public domain.
