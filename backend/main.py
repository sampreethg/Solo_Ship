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

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.config import settings
from backend.db.database import init_db
from backend.routes.arena import router as arena_router
from backend.routes.auth import check_csrf_origin, extract_verified_user_id, router as auth_router
from backend.routes.rooms import router as rooms_router

init_db()

if "*" in settings.allowed_origins:
    raise RuntimeError("Wildcard '*' in ALLOWED_ORIGINS is not permitted with allow_credentials=True.")

app = FastAPI(
    title="Solo_Ship API",
    description="Anonymous reading & active-recall arena for Sarvam Year-End Hackathon (Resolution 01).",
    version="0.2.0",
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
)

# Sliding-window rate limiters (general API + stricter AI endpoint budget)
_RATE_WINDOW_SEC = 60.0
_RATE_MAX_GENERAL = 120
_RATE_MAX_AI = 20
_MAX_RATE_BUCKETS = 10_000
_AI_PATHS = frozenset(
    {
        "/api/recall/generate",
        "/api/recall/submit",
        "/api/narrate",
        "/api/books/ingest/pdf",
        "/api/recall/transcribe",
    }
)
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


def _prune_rate_buckets(now: float) -> None:
    if len(_rate_buckets) <= _MAX_RATE_BUCKETS:
        return
    stale = [
        k for k, dq in _rate_buckets.items()
        if not dq or (now - dq[-1]) > _RATE_WINDOW_SEC
    ]
    for k in stale:
        _rate_buckets.pop(k, None)
    while len(_rate_buckets) > _MAX_RATE_BUCKETS:
        _rate_buckets.pop(next(iter(_rate_buckets)), None)


def _check_rate_limit(key: str, limit: int, now: float) -> bool:
    bucket = _rate_buckets[key]
    while bucket and now - bucket[0] > _RATE_WINDOW_SEC:
        bucket.popleft()
    if len(bucket) >= limit:
        return False
    bucket.append(now)
    return True


def _apply_security_headers(response, path: str) -> None:
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"


@app.middleware("http")
async def security_and_rate_limit(request: Request, call_next):
    path = request.url.path
    method = request.method.upper()

    if path.startswith("/api/") and method != "OPTIONS":
        if method in ("POST", "PUT", "PATCH", "DELETE"):
            try:
                check_csrf_origin(request)
            except HTTPException as exc:
                resp = JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
                _apply_security_headers(resp, path)
                return resp

        if settings.trust_proxy_headers:
            forwarded = request.headers.get("x-forwarded-for", "")
            first_hop = forwarded.split(",")[0].strip() if forwarded else ""
            client_ip = first_hop or (request.client.host if request.client else "unknown")
        else:
            client_ip = request.client.host if request.client else "unknown"

        now = time.monotonic()
        _prune_rate_buckets(now)

        if not _check_rate_limit(f"gen:{client_ip}", _RATE_MAX_GENERAL, now):
            resp = JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please slow down and try again shortly."},
            )
            _apply_security_headers(resp, path)
            return resp

        if path in _AI_PATHS:
            user_id = extract_verified_user_id(request)
            ai_key = f"ai:{user_id or client_ip}"
            if not _check_rate_limit(ai_key, _RATE_MAX_AI, now):
                resp = JSONResponse(
                    status_code=429,
                    content={"detail": "AI request limit reached. Please wait a moment before retrying."},
                )
                _apply_security_headers(resp, path)
                return resp

    response = await call_next(request)
    _apply_security_headers(response, path)
    return response


# Registered AFTER @app.middleware("http") so CORSMiddleware runs OUTERMOST
# (handles OPTIONS preflights and attaches CORS headers even on 403/429 responses).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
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
