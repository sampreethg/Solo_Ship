# Supabase Setup for ShelfMind (Solo_Ship)

1. Create a new project at https://supabase.com/dashboard.
2. Open **SQL Editor → New Query**, paste the full contents of `backend/db/schema.sql`, and click **Run**.
   - This creates all 7 tables, leaderboard indexes, and enables **Row Level Security (RLS)** on every table (blocking direct browser/anon access).
3. Open **Storage → New Bucket**, create a **private** bucket named `narration-audio` (for cached Bulbul audio files).
4. Open **Project Settings → Database → Connection string (URI)** and **Project Settings → API**, then copy these values into `backend/.env` (and your Vercel project Environment Variables):
   - `DATABASE_URL` (Postgres connection string)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` *(server-side only — never put this in `frontend/`)*
5. Generate a strong random `SOLO_SHIP_SESSION_SECRET` and add it to `backend/.env` and Vercel.
