"""Private Reading Rooms routes (invite link + owner approval; zero PII stored)."""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Cookie, Header, HTTPException
from pydantic import BaseModel, Field

from backend.db.database import get_conn
from backend.routes.auth import _verify_token
from backend.services.scoring import overall_leaderboard, per_book_score
from backend.store import store

router = APIRouter(prefix="/api/rooms", tags=["rooms"])


class CreateRoomRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=64)
    book_id: Optional[str] = None


class RespondMemberRequest(BaseModel):
    action: Literal["accept", "reject"]


class RoomSummary(BaseModel):
    id: str
    name: str
    invite_code: str
    book_id: Optional[str] = None
    role: str
    status: str
    pending_count: int = 0
    member_count: int = 1


class RoomMemberItem(BaseModel):
    user_id: str
    username: str
    role: str
    status: str
    requested_at: str


def _require_user(
    solo_ship_session: Optional[str],
    authorization: Optional[str],
) -> dict:
    token = solo_ship_session
    if not token and authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    payload = _verify_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session.")
    return payload


@router.post("", response_model=RoomSummary)
async def create_room(
    payload: CreateRoomRequest,
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> RoomSummary:
    user = _require_user(solo_ship_session, authorization)
    room_id = str(uuid.uuid4())
    invite_code = secrets.token_urlsafe(6).replace("-", "").replace("_", "")[:10]
    now = datetime.now(timezone.utc).isoformat()

    with get_conn() as conn:
        valid_book_id = None
        if payload.book_id:
            try:
                # Only link book_id if it already exists in DB (or matches books.id type)
                exists = conn.execute("SELECT id FROM books WHERE id = ?", (payload.book_id,)).fetchone()
                if exists:
                    valid_book_id = str(exists["id"])
            except Exception:
                # e.g. slug book_id passed to a UUID books.id column on Postgres
                valid_book_id = None

        conn.execute(
            """
            INSERT INTO reading_rooms (id, name, owner_user_id, invite_code, book_id, is_active)
            VALUES (?, ?, ?, ?, ?, TRUE)
            """,
            (room_id, payload.name.strip(), user["sub"], invite_code, valid_book_id),
        )
        conn.execute(
            """
            INSERT INTO room_members (id, room_id, user_id, role, status, approved_at)
            VALUES (?, ?, ?, 'owner', 'accepted', ?)
            """,
            (str(uuid.uuid4()), room_id, user["sub"], now),
        )
        conn.commit()

    return RoomSummary(
        id=room_id,
        name=payload.name.strip(),
        invite_code=invite_code,
        book_id=valid_book_id,
        role="owner",
        status="accepted",
        pending_count=0,
        member_count=1,
    )


@router.get("", response_model=List[RoomSummary])
async def list_my_rooms(
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> List[RoomSummary]:
    user = _require_user(solo_ship_session, authorization)
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT r.id, r.name, r.invite_code, r.book_id, m.role, m.status,
                   (SELECT COUNT(*) FROM room_members p WHERE p.room_id = r.id AND p.status = 'pending') AS pending_count,
                   (SELECT COUNT(*) FROM room_members a WHERE a.room_id = r.id AND a.status = 'accepted') AS member_count
            FROM reading_rooms r
            JOIN room_members m ON m.room_id = r.id
            WHERE m.user_id = ? AND r.is_active = TRUE
            ORDER BY r.created_at DESC
            """,
            (user["sub"],),
        ).fetchall()

    return [
        RoomSummary(
            id=str(r["id"]),
            name=str(r["name"]),
            invite_code=str(r["invite_code"]),
            book_id=str(r["book_id"]) if r["book_id"] is not None else None,
            role=str(r["role"]),
            status=str(r["status"]),
            pending_count=int(r["pending_count"] or 0),
            member_count=int(r["member_count"] or 0),
        )
        for r in rows
    ]


@router.get("/invite/{invite_code}")
async def preview_invite(invite_code: str) -> dict[str, object]:
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT r.id, r.name, r.invite_code, r.book_id, u.username AS owner_username,
                   (SELECT COUNT(*) FROM room_members a WHERE a.room_id = r.id AND a.status = 'accepted') AS member_count
            FROM reading_rooms r
            JOIN users u ON u.id = r.owner_user_id
            WHERE r.invite_code = ? AND r.is_active = TRUE
            """,
            (invite_code.strip(),),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Room invite not found.")
    return dict(row)


@router.post("/invite/{invite_code}/request")
async def request_to_join(
    invite_code: str,
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> dict[str, str]:
    user = _require_user(solo_ship_session, authorization)
    with get_conn() as conn:
        room = conn.execute(
            "SELECT id, name FROM reading_rooms WHERE invite_code = ? AND is_active = TRUE",
            (invite_code.strip(),),
        ).fetchone()
        if not room:
            raise HTTPException(status_code=404, detail="Room invite not found.")

        existing = conn.execute(
            "SELECT status FROM room_members WHERE room_id = ? AND user_id = ?",
            (room["id"], user["sub"]),
        ).fetchone()
        if existing:
            return {"status": existing["status"], "room_name": room["name"]}

        conn.execute(
            """
            INSERT INTO room_members (id, room_id, user_id, role, status)
            VALUES (?, ?, ?, 'member', 'pending')
            """,
            (str(uuid.uuid4()), room["id"], user["sub"]),
        )
        conn.commit()
    return {"status": "pending", "room_name": room["name"]}


@router.get("/{room_id}/members", response_model=List[RoomMemberItem])
async def list_room_members(
    room_id: str,
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> List[RoomMemberItem]:
    user = _require_user(solo_ship_session, authorization)
    with get_conn() as conn:
        membership = conn.execute(
            "SELECT role, status FROM room_members WHERE room_id = ? AND user_id = ?",
            (room_id, user["sub"]),
        ).fetchone()
        if not membership or membership["status"] != "accepted":
            raise HTTPException(status_code=403, detail="You do not have access to this room.")

        if membership["role"] == "owner":
            rows = conn.execute(
                """
                SELECT m.user_id, u.username, m.role, m.status, m.requested_at
                FROM room_members m
                JOIN users u ON u.id = m.user_id
                WHERE m.room_id = ?
                ORDER BY CASE m.status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, m.requested_at ASC
                """,
                (room_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT m.user_id, u.username, m.role, m.status, m.requested_at
                FROM room_members m
                JOIN users u ON u.id = m.user_id
                WHERE m.room_id = ? AND m.status = 'accepted'
                ORDER BY m.requested_at ASC
                """,
                (room_id,),
            ).fetchall()

    return [
        RoomMemberItem(
            user_id=str(r["user_id"]),
            username=str(r["username"]),
            role=str(r["role"]),
            status=str(r["status"]),
            requested_at=str(r["requested_at"]),
        )
        for r in rows
    ]


@router.post("/{room_id}/members/{target_user_id}/respond")
async def respond_to_request(
    room_id: str,
    target_user_id: str,
    payload: RespondMemberRequest,
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> dict[str, str]:
    user = _require_user(solo_ship_session, authorization)
    with get_conn() as conn:
        room = conn.execute(
            "SELECT owner_user_id FROM reading_rooms WHERE id = ? AND is_active = TRUE",
            (room_id,),
        ).fetchone()
        if not room or room["owner_user_id"] != user["sub"]:
            raise HTTPException(status_code=403, detail="Only the room owner can approve requests.")

        new_status = "accepted" if payload.action == "accept" else "rejected"
        approved_at = datetime.now(timezone.utc).isoformat() if new_status == "accepted" else None
        conn.execute(
            """
            UPDATE room_members
            SET status = ?, approved_at = ?
            WHERE room_id = ? AND user_id = ? AND role != 'owner'
            """,
            (new_status, approved_at, room_id, target_user_id),
        )
        conn.commit()

    return {"status": new_status, "user_id": target_user_id}


@router.get("/{room_id}/leaderboard")
async def get_room_leaderboard(
    room_id: str,
    solo_ship_session: Optional[str] = Cookie(default=None),
    authorization: Optional[str] = Header(default=None),
) -> dict[str, object]:
    """Return a ranked leaderboard scoped strictly to accepted members of a private room."""
    user = _require_user(solo_ship_session, authorization)
    with get_conn() as conn:
        room = conn.execute(
            "SELECT id, name, book_id FROM reading_rooms WHERE id = ? AND is_active = TRUE",
            (room_id,),
        ).fetchone()
        if not room:
            raise HTTPException(status_code=404, detail="Room not found.")

        membership = conn.execute(
            "SELECT status FROM room_members WHERE room_id = ? AND user_id = ?",
            (room_id, user["sub"]),
        ).fetchone()
        if not membership or membership["status"] != "accepted":
            raise HTTPException(status_code=403, detail="Only accepted members can view the room leaderboard.")

        accepted_rows = conn.execute(
            """
            SELECT u.username
            FROM room_members m
            JOIN users u ON u.id = m.user_id
            WHERE m.room_id = ? AND m.status = 'accepted'
            """,
            (room_id,),
        ).fetchall()

    usernames = [r["username"] for r in accepted_rows]
    book_id = room["book_id"]

    if book_id:
        rows = []
        for uname in usernames:
            b_stats = store.reader_book_stats.get(uname, {}).get(book_id)
            if b_stats:
                rows.append(
                    {
                        "username": uname,
                        "score": per_book_score(b_stats),
                        "recall_accuracy": round(b_stats.recall_accuracy * 100.0, 1),
                        "books_read": 1,
                        "streak_days": b_stats.streak_days,
                        "verified_sessions": b_stats.verified_sessions,
                    }
                )
            else:
                rows.append(
                    {
                        "username": uname,
                        "score": 0.0,
                        "recall_accuracy": 0.0,
                        "books_read": 0,
                        "streak_days": 0,
                        "verified_sessions": 0,
                    }
                )
        rows.sort(key=lambda r: (-float(r["score"]), -float(r["recall_accuracy"]), str(r["username"]).lower()))
        for idx, row in enumerate(rows, start=1):
            row["rank"] = idx
    else:
        stats_map = {uname: list(store.reader_book_stats.get(uname, {}).values()) for uname in usernames}
        ranked = overall_leaderboard({k: v for k, v in stats_map.items() if v})
        ranked_names = {r["username"] for r in ranked}
        for uname in usernames:
            if uname not in ranked_names:
                ranked.append(
                    {
                        "rank": len(ranked) + 1,
                        "username": uname,
                        "score": 0.0,
                        "recall_accuracy": 0.0,
                        "books_read": 0,
                        "streak_days": 0,
                        "verified_sessions": 0,
                    }
                )
        rows = ranked

    return {
        "room_id": room_id,
        "room_name": room["name"],
        "book_id": book_id,
        "entries": rows,
        "podium": rows[:3],
        "total_members": len(rows),
    }
