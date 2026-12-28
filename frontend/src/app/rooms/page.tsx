"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Mail, Plus, Users, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { useApp } from "@/components/AppProvider";

interface RoomSummary {
  id: string;
  name: string;
  invite_code: string;
  book_id?: string | null;
  role: string;
  status: string;
  pending_count: number;
  member_count: number;
}

interface RoomMember {
  user_id: string;
  username: string;
  role: string;
  status: string;
  requested_at: string;
}

interface RoomLeaderboardEntry {
  rank: number;
  username: string;
  score: number;
  recall_accuracy: number;
  streak_days: number;
  verified_sessions: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "";

export default function RoomsPage() {
  const { books, darkMode } = useApp();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [roomLb, setRoomLb] = useState<RoomLeaderboardEntry[]>([]);
  const [roomName, setRoomName] = useState("");
  const [bookId, setBookId] = useState("");
  const [copiedCode, setCopiedCode] = useState("");
  const [msg, setMsg] = useState("");

  const cardBg = darkMode
    ? "bg-zinc-900 border-zinc-800 text-zinc-100"
    : "bg-white border-slate-200 text-slate-900";
  const mutedText = darkMode ? "text-zinc-400" : "text-slate-500";
  const inputBg = darkMode
    ? "border-zinc-700 bg-zinc-950 text-white"
    : "border-slate-200 bg-slate-50 text-slate-900";

  const loadRooms = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/rooms`, { credentials: "include" });
      if (!res.ok) return;
      const data = (await res.json()) as RoomSummary[];
      setRooms(data);
      if (data.length > 0 && !selectedRoomId) setSelectedRoomId(data[0].id);
    } catch {
      // Offline
    }
  };

  const loadMembers = async (roomId: string) => {
    if (!roomId) return;
    try {
      const [memRes, lbRes] = await Promise.all([
        fetch(`${API_BASE}/api/rooms/${roomId}/members`, { credentials: "include" }),
        fetch(`${API_BASE}/api/rooms/${roomId}/leaderboard`, { credentials: "include" }),
      ]);
      setMembers(memRes.ok ? ((await memRes.json()) as RoomMember[]) : []);
      if (lbRes.ok) {
        const lbData = await lbRes.json();
        setRoomLb((lbData.entries || []) as RoomLeaderboardEntry[]);
      } else {
        setRoomLb([]);
      }
    } catch {
      setMembers([]);
      setRoomLb([]);
    }
  };

  useEffect(() => {
    loadRooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedRoomId) loadMembers(selectedRoomId);
  }, [selectedRoomId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    setMsg("");
    try {
      const res = await fetch(`${API_BASE}/api/rooms`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: roomName.trim(), book_id: bookId || null }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setMsg(errData.detail || `Could not create room (HTTP ${res.status}).`);
        return;
      }
      const created = (await res.json()) as RoomSummary;
      setRooms((prev) => [created, ...prev]);
      setSelectedRoomId(created.id);
      setRoomName("");
      setMsg(`Room "${created.name}" created. Share the invite link below!`);
    } catch {
      setMsg("Network error creating room.");
    }
  };

  const handleRespond = async (roomId: string, userId: string, action: "accept" | "reject") => {
    await fetch(`${API_BASE}/api/rooms/${roomId}/members/${userId}/respond`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    await loadMembers(roomId);
    await loadRooms();
  };

  const copyInvite = (code: string) => {
    const url = `${window.location.origin}/rooms/join/${code}`;
    navigator.clipboard?.writeText(url);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(""), 2000);
  };

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId);

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <PageHeader
          title="Reading Rooms"
          subtitle="Create a private room, share an invite link, and approve friends to compete together."
          darkMode={darkMode}
        />

        {msg && (
          <div className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${cardBg}`}>
            {msg}
          </div>
        )}

        {/* Create Room */}
        <form onSubmit={handleCreate} className={`rounded-2xl border p-5 shadow-sm ${cardBg}`}>
          <h2 className="mb-3 text-sm font-bold">Create a Private Room</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              minLength={2}
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="e.g. Weekend Stoics"
              className={`rounded-xl border px-3 py-2 text-sm outline-none focus:border-indigo-500 ${inputBg}`}
            />
            <select
              value={bookId}
              onChange={(e) => setBookId(e.target.value)}
              className={`rounded-xl border px-3 py-2 text-sm outline-none focus:border-indigo-500 ${inputBg}`}
            >
              <option value="">All Books (Optional)</option>
              {books.map((b) => (
                <option key={b.book_id} value={b.book_id}>
                  {b.title}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              <span>Create Room</span>
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
          {/* Room List */}
          <div className="space-y-2.5 md:col-span-5">
            <h3 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
              Your Rooms ({rooms.length})
            </h3>
            {rooms.map((r) => {
              const active = r.id === selectedRoomId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRoomId(r.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    active ? "border-indigo-500 ring-1 ring-indigo-500/30" : ""
                  } ${cardBg}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-bold">{r.name}</span>
                    <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-300">
                      {r.status === "pending" ? "Pending" : r.role}
                    </span>
                  </div>
                  <div className={`mt-1.5 flex items-center gap-3 text-[11px] tabular-nums ${mutedText}`}>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {r.member_count} members
                    </span>
                    {r.role === "owner" && r.pending_count > 0 && (
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {r.pending_count} pending
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
            {rooms.length === 0 && (
              <div className={`rounded-2xl border border-dashed p-6 text-center text-xs ${mutedText} ${darkMode ? "border-zinc-700" : "border-slate-300"}`}>
                No rooms yet. Create one above and invite friends!
              </div>
            )}
          </div>

          {/* Selected Room Details & Approvals */}
          <div className="md:col-span-7">
            {selectedRoom ? (
              <div className={`space-y-4 rounded-2xl border p-5 shadow-sm ${cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-3 dark:border-zinc-800">
                  <div>
                    <h3 className="text-base font-bold">{selectedRoom.name}</h3>
                    <p className={`text-xs ${mutedText}`}>
                      Invite code: <code className="font-semibold">{selectedRoom.invite_code}</code>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyInvite(selectedRoom.invite_code)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${inputBg}`}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copiedCode === selectedRoom.invite_code ? "Copied!" : "Copy Link"}</span>
                    </button>
                    <a
                      href={`mailto:?subject=${encodeURIComponent(`Join my ShelfMind room: ${selectedRoom.name}`)}&body=${encodeURIComponent(`Join my private reading room on ShelfMind:\n${typeof window !== "undefined" ? window.location.origin : ""}/rooms/join/${selectedRoom.invite_code}`)}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-indigo-600"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Email Link</span>
                    </a>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                    Members & Requests
                  </h4>
                  {members.map((m) => (
                    <div
                      key={m.user_id}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                        darkMode ? "border-zinc-800 bg-zinc-950/60" : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <div>
                        <span className="font-semibold">@{m.username}</span>
                        <span className={`ml-2 text-[10px] uppercase ${mutedText}`}>
                          {m.role} • {m.status}
                        </span>
                      </div>

                      {selectedRoom.role === "owner" && m.status === "pending" && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRespond(selectedRoom.id, m.user_id, "accept")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3 w-3" /> Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRespond(selectedRoom.id, m.user_id, "reject")}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                          >
                            <X className="h-3 w-3" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {members.length === 0 && (
                    <p className={`text-xs ${mutedText}`}>
                      {selectedRoom.status === "pending"
                        ? "Your request is waiting for the room owner to accept."
                        : "No members loaded yet."}
                    </p>
                  )}
                </div>

                {/* Room Leaderboard */}
                {selectedRoom.status === "accepted" && (
                  <div className="space-y-2 border-t border-slate-200/70 pt-4 dark:border-zinc-800">
                    <h4 className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>
                      Room Leaderboard
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-slate-200/70 dark:border-zinc-800">
                      <table className="w-full text-left text-xs">
                        <thead className={darkMode ? "bg-zinc-950/70 text-zinc-400" : "bg-slate-50 text-slate-500"}>
                          <tr>
                            <th className="px-3 py-2 font-semibold">#</th>
                            <th className="px-3 py-2 font-semibold">Reader</th>
                            <th className="px-3 py-2 text-right font-semibold">Recall</th>
                            <th className="px-3 py-2 text-right font-semibold">Score</th>
                          </tr>
                        </thead>
                        <tbody className={darkMode ? "divide-y divide-zinc-800" : "divide-y divide-slate-100"}>
                          {roomLb.map((e) => (
                            <tr key={e.username}>
                              <td className="px-3 py-2 tabular-nums text-slate-500">{e.rank}</td>
                              <td className="px-3 py-2 font-medium">@{e.username}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{e.recall_accuracy}%</td>
                              <td className="px-3 py-2 text-right font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                                {e.score}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className={`rounded-2xl border border-dashed p-10 text-center text-xs ${mutedText} ${darkMode ? "border-zinc-700" : "border-slate-300"}`}>
                Select a room to manage invites and pending requests.
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
