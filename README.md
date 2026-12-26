# Solo_Ship

Anonymous reading and active-recall arena built for the **Sarvam Year-End Hackathon** (Resolution 01: Read More Books).

## Status
- Day-1 starter build (Dec 26, 2026) — ingestion, preferred-language narration, and leaderboard scaffolding.

## Sarvam Products Used
- **Document AI** — extract text and sections from uploaded chapters
- **Sarvam 105B** — generate grounded recall questions and grade answers
- **Bulbul** — preferred-language audio narration
- **Sarvam Prism** — calibrated difficulty and confidence checks

## Quickstart
1. Create an API key on Indus and set `SARVAM_API_KEY` in `backend/.env`.
2. Install backend dependencies (`pip install -r backend/requirements.txt`) and run FastAPI.
3. Start the Next.js frontend and join with a self-chosen username (no personal identity fields required).

## Notes
Detailed scoring calibration, anti-cheat rules, and final architecture docs will be published with the final submission before Dec 30, 2026.