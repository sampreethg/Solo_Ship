"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, Check, CheckCircle2, Copy, LogIn, Mail, Plus, Users, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { useApp } from "@/components/AppProvider";
import { api, RoomLeaderboardEntry, RoomMember, RoomSummary } from "@/lib/api";

function extractInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/\/rooms\/join\/([^/?#]+)/i);
  if (match && match[1]) return match[1].trim();
  return trimmed;
}

export default function RoomsPage() {
  const { books, darkMode } = useApp();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [roomLb, setRoomLb] = useState<RoomLeaderboardEntry[]>([]);
  const [roomName, setRoomName] = useState("");
  const [bookId, setBookId] = useState("");
  const [inviteInput, setInviteInput] = useState("");
  const [joining, setJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");
  const [msg, setMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const cardBg = darkMode
    ? "bg-[#111115] border-zinc-800/80 text-zinc-100"
    : "bg-white border-zinc-200/80 text-zinc-900";
  const mutedText = darkMode ? "text-zinc-400" : "text-zinc-500";
  const inputBg = darkMode
    ? "border-zinc-800 bg-zinc-950 text-white placeholder-zinc-500"
    : "border-zinc-200 bg-zinc-50 text-zinc-900 placeholder-zinc-400";

  const loadRooms = async () => {
    try {
      const data = await api.listRooms();
      setRooms(data);
      if (data.length > 0 && !selectedRoomId) setSelectedRoomId(data[0].id);
    } catch {
      // Offline or transient error
    }
  };

  const loadMembers = async (roomId: string) => {
    if (!roomId) return;
    try {
      const [memData, lbData] = await Promise.all([
        api.listRoomMembers(roomId).catch(() => []),
        api.getRoomLeaderboard(roomId).catch(() => null),
      ]);
      setMembers(memData);
      setRoomLb(lbData?.entries || []);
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
    setErrorMsg("");
    try {
      const created = await api.createRoom({
        name: roomName.trim(),
        book_id: bookId || null,
      });
      setRooms((prev) => [created, ...prev]);
      setSelectedRoomId(created.id);
      setRoomName("");
      setMsg(`Room "${created.name}" created. Share the invite link below!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create room.");
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractInviteCode(inviteInput);
    if (!code) {
      setErrorMsg("Enter a valid invite code or /rooms/join/<code> link.");
      return;
    }
    setJoining(true);
    setMsg("");
    setErrorMsg("");
    try {
      const res = await api.requestJoinRoom(code);
      setInviteInput("");
      await loadRooms();
      if (res.status === "accepted") {
        setMsg(`You are a member of "${res.room_name}".`);
      } else if (res.status === "rejected") {
        setErrorMsg(`Your request for "${res.room_name}" was declined by the owner.`);
      } else {
        setMsg(`Join request sent for "${res.room_name}"! Waiting for the owner to accept.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not join room with that invite code.");
    } finally {
      setJoining(false);
    }
  };

  const handleRespond = async (roomId: string, userId: string, action: "accept" | "reject") => {
    setMsg("");
    setErrorMsg("");

    const prevMembers = members;
    const prevRooms = rooms;
    const nextStatus = action === "accept" ? "accepted" : "rejected";

    // Optimistic UI: update member list and room counts immediately
    setMembers((curr) =>
      curr.map((m) => (m.user_id === userId ? { ...m, status: nextStatus } : m))
    );
    setRooms((curr) =>
      curr.map((r) => {
        if (r.id !== roomId) return r;
        const pending_count = Math.max(0, r.pending_count - 1);
        const member_count = action === "accept" ? r.member_count + 1 : r.member_count;
        return { ...r, pending_count, member_count };
      })
    );
    setMsg(action === "accept" ? "Member accepted into room." : "Member request declined.");

    try {
      await api.respondRoomMember(roomId, userId, action);
      void loadMembers(roomId);
      void loadRooms();
    } catch (err) {
      // Roll back optimistic state if the server rejects the change
      setMembers(prevMembers);
      setRooms(prevRooms);
      setMsg("");
      setErrorMsg(err instanceof Error ? err.message : "Could not update member request.");
    }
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
      <div className="mx-auto max-w-5xl space-y-6">
        <PageHeader
          title="Reading Rooms"
          subtitle="Create a private room, share an invite link, or join a friend's room by code."
          darkMode={darkMode}
        />

        {msg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Done:</strong> {msg}
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Error:</strong> {errorMsg}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Create Room */}
          <form onSubmit={handleCreate} className={`rounded-2xl border p-5 lg:col-span-7 ${cardBg}`}>
            <h2 className="font-display mb-3.5 text-sm font-semibold tracking-tight">Create a Private Room</h2>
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

          {/* Join via Invite Code */}
          <form onSubmit={handleJoinByCode} className={`rounded-2xl border p-5 lg:col-span-5 ${cardBg}`}>
            <h2 className="font-display mb-3.5 text-sm font-semibold tracking-tight">Join via Invite Code</h2>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Paste code or /rooms/join/..."
                className={`min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm outline-none focus:border-indigo-500 ${inputBg}`}
              />
              <button
                type="submit"
                disabled={joining}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-indigo-600"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{joining ? "Requesting..." : "Join"}</span>
              </button>
            </div>
          </form>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
          {/* Room List */}
          <div className="space-y-2.5 md:col-span-5">
            <h3 className={`text-xs font-medium ${mutedText}`}>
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
                No rooms yet. Create one above or join using an invite code!
              </div>
            )}
          </div>

          {/* Selected Room Details & Approvals */}
          <div className="md:col-span-7">
            {selectedRoom ? (
              <div className={`space-y-5 rounded-2xl border p-5 ${cardBg}`}>
                <div className={`flex flex-wrap items-center justify-between gap-3 border-b pb-4 ${darkMode ? "border-zinc-800/80" : "border-zinc-200/80"}`}>
                  <div>
                    <h3 className="font-display text-base font-semibold tracking-tight">{selectedRoom.name}</h3>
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
                  <h4 className={`text-xs font-medium ${mutedText}`}>
                    Members & Requests
                  </h4>
                  {members.map((m) => (
                    <div
                      key={m.user_id}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs ${
                        darkMode ? "border-zinc-800/80 bg-zinc-950/60" : "border-zinc-200/80 bg-zinc-50"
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
                  <div className={`space-y-2.5 border-t pt-4 ${darkMode ? "border-zinc-800/80" : "border-zinc-200/80"}`}>
                    <h4 className={`text-xs font-medium ${mutedText}`}>
                      Room Leaderboard
                    </h4>
                    <div className={`overflow-x-auto rounded-xl border ${darkMode ? "border-zinc-800/80" : "border-zinc-200/80"}`}>
                      <table className="w-full text-left text-xs">
                        <thead className={darkMode ? "bg-zinc-950/70 text-zinc-400" : "bg-zinc-50 text-zinc-500"}>
                          <tr>
                            <th className="px-3 py-2 font-medium">#</th>
                            <th className="px-3 py-2 font-medium">Reader</th>
                            <th className="px-3 py-2 text-right font-medium">Recall</th>
                            <th className="px-3 py-2 text-right font-medium">Score</th>
                          </tr>
                        </thead>
                        <tbody className={darkMode ? "divide-y divide-zinc-800/80" : "divide-y divide-zinc-100"}>
                          {roomLb.map((e) => (
                            <tr key={e.username}>
                              <td className={`px-3 py-2 tabular-nums ${mutedText}`}>{e.rank}</td>
                              <td className="px-3 py-2 font-medium">@{e.username}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{e.recall_accuracy}%</td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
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
