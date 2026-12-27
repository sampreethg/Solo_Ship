from __future__ import annotations

import sys
from pathlib import Path

# Ensure repo root is on sys.path when Vercel runs with root="backend"
_REPO_ROOT = str(Path(__file__).resolve().parent.parent)
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.config import settings
from backend.db.database import init_db
from backend.routes.arena import router as arena_router
from backend.routes.auth import router as auth_router
from backend.routes.rooms import router as rooms_router

init_db()

app = FastAPI(
    title="Solo_Ship API",
    description="Anonymous reading & active-recall arena for Sarvam Year-End Hackathon (Resolution 01).",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(arena_router)
app.include_router(rooms_router)


@app.get("/health")
async def health() -> dict[str, object]:
    return {
        "status": "ok",
        "sarvam_live_mode": settings.has_sarvam_key,
    }
