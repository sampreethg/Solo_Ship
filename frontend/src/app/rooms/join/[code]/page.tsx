"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";

interface InvitePreview {
  id: string;
  name: string;
  invite_code: string;
  owner_username: string;
  member_count: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "";

export default function JoinRoomPage() {
  const params = useParams();
  const code = String(params?.code || "");
  const { darkMode } = useApp();

  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const cardBg = darkMode
    ? "bg-zinc-900 border-zinc-800 text-zinc-100"
    : "bg-white border-slate-200 text-slate-900";
  const mutedText = darkMode ? "text-zinc-400" : "text-slate-500";

  useEffect(() => {
    if (!code) return;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/rooms/invite/${code}`);
        if (!res.ok) {
          setError("This room invite link is invalid or has expired.");
          return;
        }
        setInvite((await res.json()) as InvitePreview);
      } catch {
        setError("Could not load room invite.");
      }
    })();
  }, [code]);

  const handleRequest = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/rooms/invite/${code}/request`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        setError("Please sign in first to request access.");
        return;
      }
      const data = await res.json();
      setStatus(data.status || "pending");
    } catch {
      setError("Network error sending join request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-10">
        <div className={`space-y-4 rounded-2xl border p-6 text-center shadow-sm ${cardBg}`}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600/15 text-indigo-600 dark:text-indigo-300">
            <Users className="h-6 w-6" />
          </div>

          {error && <p className="text-xs font-medium text-rose-500">{error}</p>}

          {invite && (
            <>
              <div>
                <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                  Private Reading Room Invite
                </p>
                <h1 className="mt-1 text-xl font-extrabold">{invite.name}</h1>
                <p className={`mt-1 text-xs ${mutedText}`}>
                  Hosted by @{invite.owner_username} • {invite.member_count} members
                </p>
              </div>

              {status ? (
                <div className="space-y-3">
                  <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {status === "accepted"
                      ? "You are already a member of this room!"
                      : "Request sent! Waiting for the owner to accept."}
                  </p>
                  <Link
                    href="/rooms"
                    className="inline-block rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    Go to Rooms
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRequest}
                  disabled={loading}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  {loading ? "Sending request..." : "Request to Join Room"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
