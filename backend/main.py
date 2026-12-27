from __future__ import annotations

import sys
import types
from pathlib import Path

# Support both local `uvicorn backend.main:app` and Vercel `/var/task/main.py`
_THIS_DIR = Path(__file__).resolve().parent
if _THIS_DIR.name == "backend":
    _REPO_ROOT = str(_THIS_DIR.parent)
    if _REPO_ROOT not in sys.path:
        sys.path.insert(0, _REPO_ROOT)
elif "backend" not in sys.modules:
    _pkg = types.ModuleType("backend")
    _pkg.__path__ = [str(_THIS_DIR)]
    sys.modules["backend"] = _pkg

from collections import defaultdict, deque
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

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

# Lightweight sliding-window rate limiter (60 req/min per IP on /api/*)
_RATE_WINDOW_SEC = 60.0
_RATE_MAX_REQUESTS = 60
_ip_hits: dict[str, deque[float]] = defaultdict(deque)


@app.middleware("http")
async def security_and_rate_limit(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api/"):
        forwarded = request.headers.get("x-forwarded-for", "")
        client_ip = (
            forwarded.split(",")[0].strip()
            if forwarded
            else (request.client.host if request.client else "unknown")
        )
        now = time.monotonic()
        bucket = _ip_hits[client_ip]
        while bucket and now - bucket[0] > _RATE_WINDOW_SEC:
            bucket.popleft()
        if len(bucket) >= _RATE_MAX_REQUESTS:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please slow down and try again shortly."},
            )
        bucket.append(now)

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response

app.include_router(auth_router)
app.include_router(arena_router)
app.include_router(rooms_router)


@app.get("/health")
async def health() -> dict[str, object]:
    return {
        "status": "ok",
        "sarvam_live_mode": settings.has_sarvam_key,
    }
