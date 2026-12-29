# ShelfMind (`Solo_Ship`)

**Read · Recall · Rise.** — An anonymous reading and active-recall arena built for the **Sarvam Year-End Hackathon** (Resolution 01: Read More Books).

---

## 1. What It Does

ShelfMind helps readers actually *remember* what they read through distraction-free sections, preferred-language audio narration across **all 11 Sarvam AI languages**, citation-backed active-recall checks, private reading rooms, and scale-aware leaderboards — with **zero PII** required.

- **Zero-PII Anonymous Auth:** Username + password only (no email, phone, or social login). Hardened `scrypt` hashing, brute-force lockout, constant-time timing shield, `HttpOnly` + `SameSite=Strict` cookies, CSRF `Origin` checks, `logout-all` revocation, a **one-time recovery code** (`SM-XXXX-XXXX-XXXX`), and a **one-click `Try as Hackathon Judge` demo login** (`@hackathon_judge`, no hardcoded password in the frontend; disable with `DEMO_LOGIN_ENABLED=0`).
- **Public-Domain Library:** Ships with 5 real Project Gutenberg classics (*Meditations*, *The Art of War*, *The Prince*, *Siddhartha*, *As a Man Thinketh*) with generated cover art and on-demand section loading for fast mobile performance.
- **Voice Recall:** Tap **Speak Answer** in **Arena** or the **Active Recall** tab to answer in your own language via **Saaras V4** — automatically translated into English via **Mayura / Sarvam-Translate**.
- **Private Reading Rooms:** Create a room, share an invite link (copy or email), approve/reject pending join requests, and compete on a room-only leaderboard.
- **Scale-Aware Leaderboards:** DB-backed **Per-Book** and **Overall** leaderboards (all registered readers appear on Overall; Top-3 podium highlights scored leaders) so short books cannot out-grind longer books without strong recall quality.
- **Persistent Daily Streaks:** Database-backed `streak_days`, `best_streak_days`, and `last_read_date` tracking that survives restarts and serverless cold starts.
- **Multi-Engine & AI Search SEO:** Ships with `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, static `og-image.png`, Schema.org JSON-LD (`WebSite`, `SoftwareApplication`, `HowTo`, `ItemList`, `FAQPage`), `/llms.txt`, `/llms-full.txt`, and an IndexNow submission script (`frontend/scripts/submit-indexnow.mjs`).
- **Performance & Polish:** Pre-aggregated room queries (no N+1 subqueries), DB indexes for hot columns, TTL/client section caching, lazy-loaded cover art, optimistic room approvals, GPU-composited animations with ambient loading edge glow, and consistent `zinc` + indigo theming.
- **Security Hardening:** Section-only API delivery, frontend & backend security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`, `no-store` on `/api/*`, `productionBrowserSourceMaps: false`), sliding-window rate limiting, Supabase Row Level Security (RLS), and subtle `@username` reader watermarks.

---

## 2. How to Run It

1. **Backend:**
   ```powershell
   copy backend\.env.example backend\.env   # add SARVAM_API_KEY, DATABASE_URL, etc.
   pip install -r backend\requirements.txt
   python -m uvicorn backend.main:app --reload --port 8000
   ```
2. **Frontend (new terminal):**
   ```powershell
   cd frontend
   npm install
   # create frontend/.env.local with: NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
   npm run dev
   ```
3. **Tests:**
   ```powershell
   python -m pytest backend\tests\test_app.py backend\tests\test_security_and_flows.py -v
   ```
4. **Demo Login (Live or Local):**
   Open `/login` and click **Try as Hackathon Judge** to enter the app immediately as `@hackathon_judge`.

---

## 3. Sarvam AI Products Used

| Product | Model | Where It's Used |
|---|---|---|
| **Sarvam 105B** | `sarvam-105b` | Grounded recall question generation & semantic answer grading with excerpt citations (`backend/services/llm_recall.py`) |
| **Bulbul TTS** | `bulbul:v3` | Lazy section-level preferred-language audio narration across all 11 Sarvam languages (`en-IN`, `hi-IN`, `bn-IN`, `ta-IN`, `te-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `gu-IN`, `pa-IN`, `od-IN`), cached in private Supabase Storage with short-lived signed URLs (`backend/services/audio_narrator.py`) |
| **Mayura & Sarvam-Translate** | `mayura:v1`, `sarvam-translate:v1` | Narration translation & voice-answer translation into English (`audio_narrator.py`, `voice_recall.py`) |
| **Saaras V4** | `saaras:v4` | Microphone speech-to-text so users can answer recall questions in their own language (`backend/services/voice_recall.py`) |
| **Sarvam Prism** | `sarvam-prism` | Calibrated difficulty and confidence checks on recall submissions (`backend/services/prism_router.py`) |
| **Document AI** | Document Intelligence | PDF chapter/section extraction in **My Library → Upload PDF** (`backend/services/document_ai.py`) |

---

## Tech Stack

- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS, Framer Motion, Lucide Icons, `next/font` (`Space Grotesk` + `Inter`)
- **Backend:** FastAPI, Python 3.12, `sarvamai` SDK, `httpx`, `psycopg`
- **Database & Storage:** Supabase (PostgreSQL + private Storage bucket `narration-audio` with RLS) + SQLite local fallback
- **Deployment:** Vercel Services (`backend` + `frontend` on one domain via `vercel.json`)

---

## Notes
Exact server-side leaderboard calibration weights remain server-side in `backend/services/scoring.py`.
