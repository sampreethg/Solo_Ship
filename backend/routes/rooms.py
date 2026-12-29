"""Private Reading Rooms routes (invite link + owner approval; zero PII stored)."""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.db.database import USE_POSTGRES, get_conn
from backend.routes.arena import _db_book_id, _load_leaderboard_stats_from_db
from backend.routes.auth import AuthUser, get_current_user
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


@router.post("", response_model=RoomSummary)
async def create_room(
    payload: CreateRoomRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> RoomSummary:
    room_id = str(uuid.uuid4())
    invite_code = secrets.token_urlsafe(6).replace("-", "").replace("_", "")[:10]
    now = datetime.now(timezone.utc).isoformat()

    requested_book_slug: Optional[str] = None
    db_book_id: Optional[str] = None
    if payload.book_id:
        book = store.books.get(payload.book_id.strip())
        if not book or (book.owner_username is not None and book.owner_username != current_user.username):
            raise HTTPException(status_code=404, detail="Book not found.")
        requested_book_slug = book.book_id

    with get_conn() as conn:
        if requested_book_slug:
            book = store.books[requested_book_slug]
            db_bid = _db_book_id(book)
            exists = conn.execute("SELECT id FROM books WHERE id = ?", (db_bid,)).fetchone()
            if not exists and USE_POSTGRES:
                exists = conn.execute(
                    "SELECT id FROM books WHERE lower(title) = lower(?)",
                    (book.title,),
                ).fetchone()
            if exists:
                db_book_id = str(exists["id"])
            else:
                conn.execute(
                    """
                    INSERT INTO books (id, title, author, license_tag, total_pages, total_chapters, scale_factor)
                    VALUES (?, ?, ?, ?, ?, ?, 1.0)
                    """,
                    (
                        db_bid,
                        book.title,
                        book.author,
                        "public_domain" if book.is_public_domain else "user_upload",
                        book.page_count,
                        max(1, len(book.sections)),
                    ),
                )
                db_book_id = db_bid

        conn.execute(
            """
            INSERT INTO reading_rooms (id, name, owner_user_id, invite_code, book_id, is_active)
            VALUES (?, ?, ?, ?, ?, TRUE)
            """,
            (room_id, payload.name.strip(), current_user.id, invite_code, db_book_id),
        )
        conn.execute(
            """
            INSERT INTO room_members (id, room_id, user_id, role, status, approved_at)
            VALUES (?, ?, ?, 'owner', 'accepted', ?)
            """,
            (str(uuid.uuid4()), room_id, current_user.id, now),
        )
        conn.commit()

    return RoomSummary(
        id=room_id,
        name=payload.name.strip(),
        invite_code=invite_code,
        book_id=requested_book_slug,
        role="owner",
        status="accepted",
        pending_count=0,
        member_count=1,
    )


@router.get("", response_model=List[RoomSummary])
async def list_my_rooms(
    current_user: AuthUser = Depends(get_current_user),
) -> List[RoomSummary]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT r.id, r.name, r.invite_code, r.book_id, b.title AS book_title, m.role, m.status,
                   COALESCE(counts.pending_count, 0) AS pending_count,
                   COALESCE(counts.member_count, 0) AS member_count
            FROM reading_rooms r
            JOIN room_members m ON m.room_id = r.id
            LEFT JOIN books b ON b.id = r.book_id
            LEFT JOIN (
                SELECT room_id,
                       SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
                       SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS member_count
                FROM room_members
                GROUP BY room_id
            ) counts ON counts.room_id = r.id
            WHERE m.user_id = ? AND m.status != 'rejected' AND r.is_active = TRUE
            ORDER BY r.created_at DESC
            """,
            (current_user.id,),
        ).fetchall()

    return [
        RoomSummary(
            id=str(r["id"]),
            name=str(r["name"]),
            invite_code=str(r["invite_code"]),
            book_id=(
                store.resolve_book_slug(str(r["book_id"]), r["book_title"])
                if r["book_id"] is not None
                else None
            ),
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
            SELECT r.name, r.invite_code, r.book_id, b.title AS book_title, u.username AS owner_username,
                   (SELECT COUNT(*) FROM room_members a WHERE a.room_id = r.id AND a.status = 'accepted') AS member_count
            FROM reading_rooms r
            JOIN users u ON u.id = r.owner_user_id
            LEFT JOIN books b ON b.id = r.book_id
            WHERE r.invite_code = ? AND r.is_active = TRUE
            """,
            (invite_code.strip(),),
        ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Room invite not found.")
    return {
        "name": str(row["name"]),
        "invite_code": str(row["invite_code"]),
        "book_id": (
            store.resolve_book_slug(str(row["book_id"]), row["book_title"])
            if row["book_id"] is not None
            else None
        ),
        "owner_username": str(row["owner_username"]),
        "member_count": int(row["member_count"] or 0),
    }


@router.post("/invite/{invite_code}/request")
async def request_to_join(
    invite_code: str,
    current_user: AuthUser = Depends(get_current_user),
) -> dict[str, str]:
    with get_conn() as conn:
        room = conn.execute(
            "SELECT id, name FROM reading_rooms WHERE invite_code = ? AND is_active = TRUE",
            (invite_code.strip(),),
        ).fetchone()
        if not room:
            raise HTTPException(status_code=404, detail="Room invite not found.")

        existing = conn.execute(
            "SELECT status FROM room_members WHERE room_id = ? AND user_id = ?",
            (room["id"], current_user.id),
        ).fetchone()
        if existing:
            return {"status": existing["status"], "room_name": room["name"]}

        conn.execute(
            """
            INSERT INTO room_members (id, room_id, user_id, role, status)
            VALUES (?, ?, ?, 'member', 'pending')
            """,
            (str(uuid.uuid4()), room["id"], current_user.id),
        )
        conn.commit()
    return {"status": "pending", "room_name": room["name"]}


@router.get("/{room_id}/members", response_model=List[RoomMemberItem])
async def list_room_members(
    room_id: str,
    current_user: AuthUser = Depends(get_current_user),
) -> List[RoomMemberItem]:
    with get_conn() as conn:
        membership = conn.execute(
            "SELECT role, status FROM room_members WHERE room_id = ? AND user_id = ?",
            (room_id, current_user.id),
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
    current_user: AuthUser = Depends(get_current_user),
) -> dict[str, str]:
    with get_conn() as conn:
        room = conn.execute(
            "SELECT owner_user_id FROM reading_rooms WHERE id = ? AND is_active = TRUE",
            (room_id,),
        ).fetchone()
        if not room or str(room["owner_user_id"]) != current_user.id:
            raise HTTPException(status_code=403, detail="Only the room owner can approve requests.")

        new_status = "accepted" if payload.action == "accept" else "rejected"
        approved_at = datetime.now(timezone.utc).isoformat() if new_status == "accepted" else None
        cur = conn.execute(
            """
            UPDATE room_members
            SET status = ?, approved_at = ?
            WHERE room_id = ? AND user_id = ? AND role != 'owner'
            """,
            (new_status, approved_at, room_id, target_user_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Member request not found in this room.")
        conn.commit()

    return {"status": new_status, "user_id": target_user_id}


@router.get("/{room_id}/leaderboard")
async def get_room_leaderboard(
    room_id: str,
    current_user: AuthUser = Depends(get_current_user),
) -> dict[str, object]:
    """Return a ranked leaderboard scoped strictly to accepted members of a private room."""
    with get_conn() as conn:
        room = conn.execute(
            """
            SELECT r.id, r.name, r.book_id, b.title AS book_title
            FROM reading_rooms r
            LEFT JOIN books b ON b.id = r.book_id
            WHERE r.id = ? AND r.is_active = TRUE
            """,
            (room_id,),
        ).fetchone()
        if not room:
            raise HTTPException(status_code=404, detail="Room not found.")

        membership = conn.execute(
            "SELECT status FROM room_members WHERE room_id = ? AND user_id = ?",
            (room_id, current_user.id),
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

    usernames = [str(r["username"]) for r in accepted_rows]
    book_id = (
        store.resolve_book_slug(str(room["book_id"]), room["book_title"])
        if room["book_id"] is not None
        else None
    )
    all_stats = _load_leaderboard_stats_from_db()

    if book_id:
        rows = []
        for uname in usernames:
            b_stats = all_stats.get(uname, {}).get(book_id)
            if b_stats:
                rows.append(
                    {
                        "username": uname,
                        "score": per_book_score(b_stats),
                        "recall_accuracy": round(b_stats.recall_accuracy * 100.0, 1),
                        "books_read": len(all_stats.get(uname, {})),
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
        stats_map = {uname: list(all_stats.get(uname, {}).values()) for uname in usernames}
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
