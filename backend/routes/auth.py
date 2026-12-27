"""Anonymous-handle auth routes (username + password only; zero PII)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
import uuid
from typing import Optional

from fastapi import APIRouter, Cookie, Header, HTTPException, Response
from pydantic import BaseModel, Field

from backend.db.database import get_conn

router = APIRouter(prefix="/api/auth", tags=["auth"])

_SESSION_SECRET = os.getenv("SOLO_SHIP_SESSION_SECRET", "dev-change-me-in-prod").encode("utf-8")
_COOKIE_NAME = "solo_ship_session"
_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days


class AuthRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-zA-Z0-9_-]+$")
    password: str = Field(..., min_length=6, max_length=128)
    preferred_lang: str = Field(default="en", max_length=12)


class AuthUserResponse(BaseModel):
    id: str
    username: str
    preferred_lang: str
    theme_pref: str
    streak_days: int
    best_streak_days: int
    access_token: Optional[str] = None


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        alg, salt_b64, dk_b64 = stored.split("$")
        if alg != "scrypt":
            return False
        salt = base64.b64decode(salt_b64.encode())
        expected = base64.b64decode(dk_b64.encode())
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _sign_token(user_id: str, username: str, token_version: int) -> str:
    payload = {
        "sub": user_id,
        "usr": username,
        "ver": token_version,
        "exp": int(time.time()) + _TOKEN_TTL_SECONDS,
    }
    raw = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    sig = hmac.new(_SESSION_SECRET, raw.encode(), hashlib.sha256).hexdigest()
    return f"{raw}.{sig}"


def _verify_token(token: str) -> Optional[dict]:
    try:
        raw, sig = token.split(".", 1)
        expected = hmac.new(_SESSION_SECRET, raw.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        padded = raw + "=" * (-len(raw) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode()).decode())
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def _set_cookie(response: Response, token: str) -> None:
    is_prod = bool(os.getenv("VERCEL"))
    response.set_cookie(
        key=_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        path="/",
        max_age=_TOKEN_TTL_SECONDS,
    )


@router.post("/register", response_model=AuthUserResponse)
async def register(payload: AuthRequest, response: Response) -> AuthUserResponse:
    username = payload.username.strip()
    user_id = str(uuid.uuid4())
    pw_hash = _hash_password(payload.password)

    try:
        with get_conn() as conn:
            existing = conn.execute(
                "SELECT id FROM users WHERE lower(username) = lower(?)", (username,)
            ).fetchone()
            if existing:
                raise HTTPException(status_code=409, detail="Username is already taken.")

            conn.execute(
                """
                INSERT INTO users (id, username, password_hash, preferred_lang, streak_days, best_streak_days)
                VALUES (?, ?, ?, ?, 1, 1)
                """,
                (user_id, username, pw_hash, payload.preferred_lang),
            )
            conn.execute(
                "INSERT INTO user_overall_stats (user_id) VALUES (?)",
                (user_id,),
            )
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Database error ({type(exc).__name__}): check DATABASE_URL (use Supabase Session Pooler URI with sslmode=require) and ensure schema.sql has been run.",
        ) from exc

    token = _sign_token(user_id, username, 1)
    _set_cookie(response, token)
    return AuthUserResponse(
        id=user_id,
        username=username,
        preferred_lang=payload.preferred_lang,
        theme_pref="light",
        streak_days=1,
        best_streak_days=1,
        access_token=token,
    )


@router.post("/login", response_model=AuthUserResponse)
async def login(payload: AuthRequest, response: Response) -> AuthUserResponse:
    username = payload.username.strip()
    try:
        with get_conn() as conn:
            row = conn.execute(
                """
                SELECT id, username, password_hash, token_version, preferred_lang,
                       theme_pref, streak_days, best_streak_days
                FROM users WHERE lower(username) = lower(?)
                """,
                (username,),
            ).fetchone()
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Database error ({type(exc).__name__}): check DATABASE_URL (use Supabase Session Pooler URI with sslmode=require) and ensure schema.sql has been run.",
        ) from exc

    if not row or not _verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    uid = str(row["id"])
    token = _sign_token(uid, row["username"], row["token_version"])
    _set_cookie(response, token)
    return AuthUserResponse(
        id=uid,
        username=row["username"],
        preferred_lang=row["preferred_lang"],
        theme_pref=row["theme_pref"],
        streak_days=row["streak_days"],
        best_streak_days=row["best_streak_days"],
        access_token=token,
    )


@router.post("/logout")
async def logout(response: Response) -> dict[str, str]:
    response.delete_cookie(key=_COOKIE_NAME, path="/")
    return {"status": "logged_out"}


@router.get("/me", response_model=AuthUserResponse)
async def me(
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> AuthUserResponse:
    token = solo_ship_session
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated.")

    payload = _verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session.")

    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT id, username, token_version, preferred_lang,
                   theme_pref, streak_days, best_streak_days
            FROM users WHERE id = ?
            """,
            (payload["sub"],),
        ).fetchone()

    if not row or row["token_version"] != payload.get("ver"):
        raise HTTPException(status_code=401, detail="Session revoked.")

    return AuthUserResponse(
        id=str(row["id"]),
        username=row["username"],
        preferred_lang=row["preferred_lang"],
        theme_pref=row["theme_pref"],
        streak_days=row["streak_days"],
        best_streak_days=row["best_streak_days"],
    )
