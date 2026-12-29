"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import { api, InvitePreview } from "@/lib/api";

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
    let cancelled = false;
    setError("");
    api
      .previewInvite(code)
      .then((data) => {
        if (!cancelled) setInvite(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "This room invite link is invalid or has expired."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const handleRequest = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.requestJoinRoom(code);
      setStatus(data.status || "pending");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send join request."
      );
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

          {error && (
            <div className="space-y-3">
              <p role="alert" className="text-xs font-medium text-rose-500">
                {error}
              </p>
              <div className="flex items-center justify-center gap-2">
                <Link
                  href="/rooms"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Back to Rooms
                </Link>
                <Link
                  href="/"
                  className={`rounded-xl border px-4 py-2 text-xs font-semibold ${
                    darkMode
                      ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  Home
                </Link>
              </div>
            </div>
          )}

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
                      : status === "rejected"
                      ? "Your previous request was declined."
                      : "Request sent! Waiting for the owner to accept."}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <Link
                      href="/rooms"
                      className="inline-block rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                    >
                      Back to Rooms
                    </Link>
                    <Link
                      href="/"
                      className={`inline-block rounded-xl border px-4 py-2 text-xs font-semibold ${
                        darkMode
                          ? "border-zinc-700 text-zinc-200 hover:bg-zinc-800"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      Home
                    </Link>
                  </div>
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
