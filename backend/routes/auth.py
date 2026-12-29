"""High-security anonymous-handle auth routes (username + password only; zero PII)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
import uuid
from datetime import date
from typing import Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator

from backend.config import settings
from backend.db.database import get_conn
from backend.models import PreferencesUpdateRequest
from backend.store import store

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["auth"])

_INSECURE_DEFAULT_SECRETS = frozenset({"", "dev-change-me-in-prod", "change-me", "secret"})


def _load_session_secret() -> bytes:
    raw = os.getenv("SOLO_SHIP_SESSION_SECRET", "").strip()
    if settings.is_production and raw in _INSECURE_DEFAULT_SECRETS:
        raise RuntimeError(
            "SOLO_SHIP_SESSION_SECRET must be set to a strong non-default secret in production."
        )
    if raw in _INSECURE_DEFAULT_SECRETS:
        return secrets.token_bytes(32)
    return raw.encode("utf-8")


_SESSION_SECRET = _load_session_secret()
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
_MAX_LOCKOUT_ENTRIES = 5000
_failed_attempts: dict[str, list[float]] = {}
_locked_until: dict[str, float] = {}

_PREFERRED_LANG_MAP = {
    "en": "en",
    "en-in": "en",
    "hi": "hi",
    "hi-in": "hi",
    "bn": "bn",
    "bn-in": "bn",
    "ta": "ta",
    "ta-in": "ta",
    "te": "te",
    "te-in": "te",
    "kn": "kn",
    "kn-in": "kn",
    "ml": "ml",
    "ml-in": "ml",
    "mr": "mr",
    "mr-in": "mr",
    "gu": "gu",
    "gu-in": "gu",
    "pa": "pa",
    "pa-in": "pa",
    "od": "od",
    "od-in": "od",
}

_DB_LANG_TO_LOCALE = {
    "en": "en-IN",
    "hi": "hi-IN",
    "bn": "bn-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "mr": "mr-IN",
    "gu": "gu-IN",
    "pa": "pa-IN",
    "od": "od-IN",
}


def normalize_preferred_lang(value: str) -> str:
    cleaned = (value or "").strip().lower()
    normalized = _PREFERRED_LANG_MAP.get(cleaned)
    if not normalized:
        raise ValueError(
            "preferred_lang must be one of the 11 Sarvam languages (en, hi, bn, ta, te, kn, ml, mr, gu, pa, od)."
        )
    return normalized


class AuthUser(BaseModel):
    id: str
    username: str
    token_version: int
    preferred_lang: str = "en"
    theme_pref: str = "light"
    streak_days: int = 1
    best_streak_days: int = 1


class AuthLoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-zA-Z0-9_-]+$")
    password: str = Field(..., min_length=1, max_length=128)


class AuthRegisterRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-zA-Z0-9_-]+$")
    password: str = Field(..., min_length=10, max_length=128)
    preferred_lang: str = Field(default="en", max_length=12)

    @field_validator("preferred_lang")
    @classmethod
    def validate_preferred_lang(cls, value: str) -> str:
        return normalize_preferred_lang(value)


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
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            first_hop = forwarded.split(",")[0].strip()
            if first_hop:
                return first_hop
    return request.client.host if request.client else "unknown"


def check_csrf_origin(request: Request) -> None:
    """Block cross-site mutating calls when Origin or Referer is untrusted."""
    allowed = {o.rstrip("/") for o in settings.allowed_origins}
    # Always allow genuine same-origin requests (e.g. Vercel production & preview URLs)
    req_host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    if req_host:
        allowed.add(f"https://{req_host}")
        if not settings.is_production:
            allowed.add(f"http://{req_host}")

    origin = request.headers.get("origin")
    if origin is not None:
        clean_origin = origin.strip().rstrip("/")
        if not clean_origin or clean_origin.lower() == "null" or clean_origin not in allowed:
            raise HTTPException(status_code=403, detail="Cross-origin request blocked.")
        return

    referer = request.headers.get("referer")
    if referer:
        parsed = urlparse(referer)
        if not parsed.scheme or not parsed.netloc:
            raise HTTPException(status_code=403, detail="Cross-origin request blocked.")
        ref_origin = f"{parsed.scheme}://{parsed.netloc}".rstrip("/")
        if ref_origin not in allowed:
            raise HTTPException(status_code=403, detail="Cross-origin request blocked.")


def _check_csrf_origin(request: Request) -> None:
    check_csrf_origin(request)


def _prune_lockout_maps(now: float) -> None:
    if len(_failed_attempts) > _MAX_LOCKOUT_ENTRIES:
        stale = [
            k for k, ts in _failed_attempts.items()
            if not ts or (now - ts[-1]) >= _LOCKOUT_SECONDS
        ]
        for k in stale:
            _failed_attempts.pop(k, None)
        while len(_failed_attempts) > _MAX_LOCKOUT_ENTRIES:
            _failed_attempts.pop(next(iter(_failed_attempts)), None)

    if len(_locked_until) > _MAX_LOCKOUT_ENTRIES:
        stale_locks = [k for k, until in _locked_until.items() if until <= now]
        for k in stale_locks:
            _locked_until.pop(k, None)
        while len(_locked_until) > _MAX_LOCKOUT_ENTRIES:
            _locked_until.pop(next(iter(_locked_until)), None)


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
    _prune_lockout_maps(now)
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


def _is_https_request(request: Request) -> bool:
    proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower()
    return bool(os.getenv("VERCEL") or request.url.scheme == "https" or proto == "https")


def _set_cookie(response: Response, token: str, request: Request) -> None:
    response.set_cookie(
        key=_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="strict",
        secure=_is_https_request(request),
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


def extract_verified_user_id(request: Request) -> Optional[str]:
    """Lightweight token check for rate-limiting without hitting the database."""
    token = _extract_token(
        request.cookies.get(_COOKIE_NAME),
        request.headers.get("authorization"),
    )
    if not token:
        return None
    payload = _verify_token(token)
    if not payload:
        return None
    sub = payload.get("sub")
    return str(sub) if sub else None


def _resolve_auth_user(token: str) -> AuthUser:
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

    if not row or int(row["token_version"]) != int(payload.get("ver", -1)):
        raise HTTPException(status_code=401, detail="Session revoked.")

    return AuthUser(
        id=str(row["id"]),
        username=str(row["username"]),
        token_version=int(row["token_version"]),
        preferred_lang=str(row["preferred_lang"]),
        theme_pref=str(row["theme_pref"] or "light"),
        streak_days=int(row["streak_days"] or 1),
        best_streak_days=int(row["best_streak_days"] or 1),
    )


async def get_current_user(
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> AuthUser:
    token = _extract_token(solo_ship_session, authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    return _resolve_auth_user(token)


async def get_optional_user(
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> Optional[AuthUser]:
    token = _extract_token(solo_ship_session, authorization)
    if not token:
        return None
    try:
        return _resolve_auth_user(token)
    except HTTPException:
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

            today_iso = date.today().isoformat()
            conn.execute(
                """
                INSERT INTO users
                    (id, username, password_hash, recovery_code_hash, preferred_lang, streak_days, best_streak_days, last_read_date)
                VALUES (?, ?, ?, ?, ?, 1, 1, ?)
                """,
                (user_id, username, pw_hash, recovery_hash, payload.preferred_lang, today_iso),
            )
            conn.execute(
                "INSERT INTO user_overall_stats (user_id) VALUES (?)",
                (user_id,),
            )
            conn.commit()
        from backend.routes.arena import invalidate_leaderboard_cache

        invalidate_leaderboard_cache()
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Auth registration database failure: %s", type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Authentication service temporarily unavailable.",
        ) from exc

    token = _sign_token(user_id, username, 1)
    _set_cookie(response, token, request)
    return AuthUserResponse(
        id=user_id,
        username=username,
        preferred_lang=payload.preferred_lang,
        theme_pref="light",
        streak_days=1,
        best_streak_days=1,
        recovery_code=recovery_code,
    )


_DEMO_JUDGE_USERNAME = "hackathon_judge"


@router.post("/demo", response_model=AuthUserResponse)
async def demo_login(
    request: Request,
    response: Response,
) -> AuthUserResponse:
    """One-click anonymous demo login for Hackathon judges (no hardcoded client credentials)."""
    _check_csrf_origin(request)
    if os.getenv("DEMO_LOGIN_ENABLED", "1").strip().lower() in ("0", "false", "no", "off"):
        raise HTTPException(status_code=403, detail="Demo login is disabled.")

    today_iso = date.today().isoformat()
    try:
        with get_conn() as conn:
            row = conn.execute(
                """
                SELECT id, username, token_version, preferred_lang,
                       theme_pref, streak_days, best_streak_days
                FROM users WHERE lower(username) = lower(?)
                """,
                (_DEMO_JUDGE_USERNAME,),
            ).fetchone()

            if row:
                user_id = str(row["id"])
                username = str(row["username"])
                token_version = int(row["token_version"] or 1)
                preferred_lang = str(row["preferred_lang"] or "en")
                theme_pref = str(row["theme_pref"] or "light")
                streak_days = int(row["streak_days"] or 1)
                best_streak_days = int(row["best_streak_days"] or 1)
            else:
                user_id = str(uuid.uuid4())
                username = _DEMO_JUDGE_USERNAME
                token_version = 1
                preferred_lang = "en"
                theme_pref = "dark"
                streak_days = 1
                best_streak_days = 1
                random_pw = secrets.token_urlsafe(32)
                pw_hash = _hash_secret(random_pw)
                conn.execute(
                    """
                    INSERT INTO users
                        (id, username, password_hash, recovery_code_hash, preferred_lang, theme_pref, streak_days, best_streak_days, last_read_date)
                    VALUES (?, ?, ?, NULL, ?, ?, 1, 1, ?)
                    """,
                    (user_id, username, pw_hash, preferred_lang, theme_pref, today_iso),
                )
                conn.execute(
                    "INSERT INTO user_overall_stats (user_id) VALUES (?)",
                    (user_id,),
                )
                conn.commit()
                from backend.routes.arena import invalidate_leaderboard_cache

                invalidate_leaderboard_cache()
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Demo judge login failure: %s", type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Demo login service temporarily unavailable.",
        ) from exc

    token = _sign_token(user_id, username, token_version)
    _set_cookie(response, token, request)
    return AuthUserResponse(
        id=user_id,
        username=username,
        preferred_lang=preferred_lang,
        theme_pref=theme_pref,
        streak_days=streak_days,
        best_streak_days=best_streak_days,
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
        logger.exception("Auth login database failure: %s", type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Authentication service temporarily unavailable.",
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
    _set_cookie(response, token, request)
    return AuthUserResponse(
        id=uid,
        username=row["username"],
        preferred_lang=row["preferred_lang"],
        theme_pref=row["theme_pref"],
        streak_days=row["streak_days"],
        best_streak_days=row["best_streak_days"],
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
        logger.exception("Auth password reset database failure: %s", type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Authentication service temporarily unavailable.",
        ) from exc

    token = _sign_token(uid, row["username"], new_version)
    _set_cookie(response, token, request)
    return AuthUserResponse(
        id=uid,
        username=row["username"],
        preferred_lang=row["preferred_lang"],
        theme_pref=row["theme_pref"],
        streak_days=row["streak_days"],
        best_streak_days=row["best_streak_days"],
        recovery_code=new_recovery_code,
    )


@router.post("/logout")
async def logout(request: Request, response: Response) -> dict[str, str]:
    _check_csrf_origin(request)
    response.delete_cookie(
        key=_COOKIE_NAME,
        path="/",
        samesite="strict",
        secure=_is_https_request(request),
    )
    return {"status": "logged_out"}


@router.post("/logout-all")
async def logout_all(
    request: Request,
    response: Response,
    current_user: AuthUser = Depends(get_current_user),
) -> dict[str, str]:
    _check_csrf_origin(request)

    with get_conn() as conn:
        conn.execute(
            "UPDATE users SET token_version = token_version + 1 WHERE id = ?",
            (current_user.id,),
        )
        conn.commit()

    response.delete_cookie(
        key=_COOKIE_NAME,
        path="/",
        samesite="strict",
        secure=_is_https_request(request),
    )
    return {"status": "logged_out_all_devices"}


@router.get("/me", response_model=AuthUserResponse)
async def me(current_user: AuthUser = Depends(get_current_user)) -> AuthUserResponse:
    return AuthUserResponse(
        id=current_user.id,
        username=current_user.username,
        preferred_lang=current_user.preferred_lang,
        theme_pref=current_user.theme_pref,
        streak_days=current_user.streak_days,
        best_streak_days=current_user.best_streak_days,
    )


@router.patch("/preferences", response_model=AuthUserResponse)
async def update_preferences(
    payload: PreferencesUpdateRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> AuthUserResponse:
    new_lang = current_user.preferred_lang
    if payload.preferred_lang is not None:
        try:
            new_lang = normalize_preferred_lang(payload.preferred_lang)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    new_theme = current_user.theme_pref
    if payload.theme_pref is not None:
        if payload.theme_pref not in ("light", "dark"):
            raise HTTPException(status_code=422, detail="theme_pref must be 'light' or 'dark'.")
        new_theme = payload.theme_pref

    with get_conn() as conn:
        conn.execute(
            """
            UPDATE users
            SET preferred_lang = ?, theme_pref = ?
            WHERE id = ?
            """,
            (new_lang, new_theme, current_user.id),
        )
        conn.commit()

    if current_user.username in store.users:
        store.users[current_user.username].preferred_language = _DB_LANG_TO_LOCALE.get(new_lang, "en-IN")  # type: ignore[assignment]

    return AuthUserResponse(
        id=current_user.id,
        username=current_user.username,
        preferred_lang=new_lang,
        theme_pref=new_theme,
        streak_days=current_user.streak_days,
        best_streak_days=current_user.best_streak_days,
    )
