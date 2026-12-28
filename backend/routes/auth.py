"""High-security anonymous-handle auth routes (username + password only; zero PII)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
import uuid
from typing import Optional

from fastapi import APIRouter, Cookie, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field

from backend.config import settings
from backend.db.database import get_conn

router = APIRouter(prefix="/api/auth", tags=["auth"])

_SESSION_SECRET = os.getenv("SOLO_SHIP_SESSION_SECRET", "dev-change-me-in-prod").encode("utf-8")
_COOKIE_NAME = "solo_ship_session"
_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days

# Hardened scrypt parameters (memory-hard, zero extra dependencies)
_SCRYPT_N = 2**15
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_MAXMEM = 64 * 1024 * 1024

# Brute-force lockout: 5 failed attempts per (ip, username) -> 10 min cooldown
_MAX_FAILED_ATTEMPTS = 5
_LOCKOUT_SECONDS = 600.0
_failed_attempts: dict[str, list[float]] = {}
_locked_until: dict[str, float] = {}


class AuthLoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-zA-Z0-9_-]+$")
    password: str = Field(..., min_length=1, max_length=128)


class AuthRegisterRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-zA-Z0-9_-]+$")
    password: str = Field(..., min_length=10, max_length=128)
    preferred_lang: str = Field(default="en", max_length=12)


class ResetPasswordRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-zA-Z0-9_-]+$")
    recovery_code: str = Field(..., min_length=6, max_length=32)
    new_password: str = Field(..., min_length=10, max_length=128)


class AuthUserResponse(BaseModel):
    id: str
    username: str
    preferred_lang: str
    theme_pref: str
    streak_days: int
    best_streak_days: int
    access_token: Optional[str] = None
    recovery_code: Optional[str] = None  # Returned ONCE on register / reset


def _validate_password_strength(password: str) -> None:
    if len(password) < 10:
        raise HTTPException(status_code=400, detail="Password must be at least 10 characters.")
    if not re.search(r"[A-Z]", password):
        raise HTTPException(status_code=400, detail="Password must include at least one uppercase letter.")
    if not re.search(r"[a-z]", password):
        raise HTTPException(status_code=400, detail="Password must include at least one lowercase letter.")
    if not re.search(r"\d", password):
        raise HTTPException(status_code=400, detail="Password must include at least one number.")


def _hash_secret(value: str, n: int = _SCRYPT_N) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(
        value.encode("utf-8"),
        salt=salt,
        n=n,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        maxmem=_SCRYPT_MAXMEM,
    )
    return f"scrypt${n}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def _verify_secret(value: str, stored: str) -> bool:
    try:
        parts = stored.split("$")
        if len(parts) == 4 and parts[0] == "scrypt":
            n = int(parts[1])
            salt = base64.b64decode(parts[2].encode())
            expected = base64.b64decode(parts[3].encode())
        elif len(parts) == 3 and parts[0] == "scrypt":
            # Backward compatibility with earlier scrypt$salt$dk hashes (N=2^14)
            n = 2**14
            salt = base64.b64decode(parts[1].encode())
            expected = base64.b64decode(parts[2].encode())
        else:
            return False

        actual = hashlib.scrypt(
            value.encode("utf-8"),
            salt=salt,
            n=n,
            r=_SCRYPT_R,
            p=_SCRYPT_P,
            maxmem=_SCRYPT_MAXMEM,
        )
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


# Constant-time dummy hash for unknown-username timing protection
_DUMMY_HASH = _hash_secret("dummy-timing-shield-not-a-real-password", n=2**14)


def _generate_recovery_code() -> str:
    raw = secrets.token_hex(6).upper()  # 12 hex chars
    return f"SM-{raw[0:4]}-{raw[4:8]}-{raw[8:12]}"


def _normalize_recovery_code(code: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", code.upper())


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _check_csrf_origin(request: Request) -> None:
    """Block cross-site mutating auth calls when Origin header is present and untrusted."""
    origin = request.headers.get("origin")
    if not origin:
        return
    clean_origin = origin.rstrip("/")
    allowed = {o.rstrip("/") for o in settings.allowed_origins}
    host = request.headers.get("host", "")
    if host:
        allowed.add(f"https://{host}")
        allowed.add(f"http://{host}")
    if clean_origin not in allowed:
        raise HTTPException(status_code=403, detail="Cross-origin auth request blocked.")


def _lock_key(request: Request, username: str) -> str:
    return f"{_client_ip(request)}:{username.strip().lower()}"


def _ensure_not_locked(key: str) -> None:
    now = time.monotonic()
    until = _locked_until.get(key, 0.0)
    if until > now:
        remaining = int(until - now) + 1
        mins = max(1, (remaining + 59) // 60)
        raise HTTPException(
            status_code=429,
            detail=f"Too many failed attempts. Try again in {mins} min.",
        )


def _record_failure(key: str) -> None:
    now = time.monotonic()
    window = [t for t in _failed_attempts.get(key, []) if now - t < _LOCKOUT_SECONDS]
    window.append(now)
    _failed_attempts[key] = window
    if len(window) >= _MAX_FAILED_ATTEMPTS:
        _locked_until[key] = now + _LOCKOUT_SECONDS
        _failed_attempts.pop(key, None)


def _clear_failures(key: str) -> None:
    _failed_attempts.pop(key, None)
    _locked_until.pop(key, None)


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
        samesite="strict",
        secure=is_prod,
        path="/",
        max_age=_TOKEN_TTL_SECONDS,
    )


def _extract_token(
    solo_ship_session: Optional[str],
    authorization: Optional[str],
) -> Optional[str]:
    if solo_ship_session:
        return solo_ship_session
    if authorization and authorization.lower().startswith("bearer "):
        return authorization.split(" ", 1)[1].strip()
    return None


@router.post("/register", response_model=AuthUserResponse)
async def register(
    payload: AuthRegisterRequest,
    request: Request,
    response: Response,
) -> AuthUserResponse:
    _check_csrf_origin(request)
    _validate_password_strength(payload.password)

    username = payload.username.strip()
    user_id = str(uuid.uuid4())
    pw_hash = _hash_secret(payload.password)
    recovery_code = _generate_recovery_code()
    recovery_hash = _hash_secret(_normalize_recovery_code(recovery_code), n=2**14)

    try:
        with get_conn() as conn:
            existing = conn.execute(
                "SELECT id FROM users WHERE lower(username) = lower(?)", (username,)
            ).fetchone()
            if existing:
                raise HTTPException(status_code=409, detail="Username is already taken.")

            conn.execute(
                """
                INSERT INTO users
                    (id, username, password_hash, recovery_code_hash, preferred_lang, streak_days, best_streak_days)
                VALUES (?, ?, ?, ?, ?, 1, 1)
                """,
                (user_id, username, pw_hash, recovery_hash, payload.preferred_lang),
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
            detail=f"Database error ({type(exc).__name__}): check DATABASE_URL and ensure schema.sql (including recovery_code_hash) has been run.",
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
        recovery_code=recovery_code,
    )


@router.post("/login", response_model=AuthUserResponse)
async def login(
    payload: AuthLoginRequest,
    request: Request,
    response: Response,
) -> AuthUserResponse:
    _check_csrf_origin(request)
    username = payload.username.strip()
    key = _lock_key(request, username)
    _ensure_not_locked(key)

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
            detail=f"Database error ({type(exc).__name__}): check DATABASE_URL and ensure schema.sql has been run.",
        ) from exc

    if not row:
        # Constant-time dummy check prevents username enumeration via timing
        _verify_secret(payload.password, _DUMMY_HASH)
        _record_failure(key)
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    if not _verify_secret(payload.password, row["password_hash"]):
        _record_failure(key)
        raise HTTPException(status_code=401, detail="Invalid username or password.")

    _clear_failures(key)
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


@router.post("/reset-password", response_model=AuthUserResponse)
async def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    response: Response,
) -> AuthUserResponse:
    _check_csrf_origin(request)
    _validate_password_strength(payload.new_password)

    username = payload.username.strip()
    key = _lock_key(request, username)
    _ensure_not_locked(key)
    normalized_code = _normalize_recovery_code(payload.recovery_code)

    try:
        with get_conn() as conn:
            row = conn.execute(
                """
                SELECT id, username, recovery_code_hash, token_version,
                       preferred_lang, theme_pref, streak_days, best_streak_days
                FROM users WHERE lower(username) = lower(?)
                """,
                (username,),
            ).fetchone()

            if not row or not row["recovery_code_hash"]:
                _verify_secret(normalized_code, _DUMMY_HASH)
                _record_failure(key)
                raise HTTPException(status_code=401, detail="Invalid username or recovery code.")

            if not _verify_secret(normalized_code, row["recovery_code_hash"]):
                _record_failure(key)
                raise HTTPException(status_code=401, detail="Invalid username or recovery code.")

            _clear_failures(key)
            new_pw_hash = _hash_secret(payload.new_password)
            new_recovery_code = _generate_recovery_code()
            new_recovery_hash = _hash_secret(_normalize_recovery_code(new_recovery_code), n=2**14)
            new_version = int(row["token_version"]) + 1
            uid = str(row["id"])

            conn.execute(
                """
                UPDATE users
                SET password_hash = ?, recovery_code_hash = ?, token_version = ?
                WHERE id = ?
                """,
                (new_pw_hash, new_recovery_hash, new_version, uid),
            )
            conn.commit()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Database error ({type(exc).__name__}): check DATABASE_URL and recovery_code_hash column.",
        ) from exc

    token = _sign_token(uid, row["username"], new_version)
    _set_cookie(response, token)
    return AuthUserResponse(
        id=uid,
        username=row["username"],
        preferred_lang=row["preferred_lang"],
        theme_pref=row["theme_pref"],
        streak_days=row["streak_days"],
        best_streak_days=row["best_streak_days"],
        access_token=token,
        recovery_code=new_recovery_code,
    )


@router.post("/logout")
async def logout(request: Request, response: Response) -> dict[str, str]:
    _check_csrf_origin(request)
    response.delete_cookie(key=_COOKIE_NAME, path="/", samesite="strict")
    return {"status": "logged_out"}


@router.post("/logout-all")
async def logout_all(
    request: Request,
    response: Response,
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> dict[str, str]:
    _check_csrf_origin(request)
    token = _extract_token(solo_ship_session, authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    payload = _verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session.")

    with get_conn() as conn:
        conn.execute(
            "UPDATE users SET token_version = token_version + 1 WHERE id = ?",
            (payload["sub"],),
        )
        conn.commit()

    response.delete_cookie(key=_COOKIE_NAME, path="/", samesite="strict")
    return {"status": "logged_out_all_devices"}


@router.get("/me", response_model=AuthUserResponse)
async def me(
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> AuthUserResponse:
    token = _extract_token(solo_ship_session, authorization)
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
