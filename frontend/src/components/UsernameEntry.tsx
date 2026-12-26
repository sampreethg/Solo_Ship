"use client";

import React, { useEffect, useState } from "react";
import { SupportedLanguage, UserProfile } from "@/lib/api";

interface Props {
  profile: UserProfile | null;
  language: SupportedLanguage;
  onJoin: (username: string, language: SupportedLanguage) => Promise<void>;
  loading: boolean;
}

export function UsernameEntry({ profile, language, onJoin, loading }: Props) {
  const [username, setUsername] = useState(profile?.username || "");
  const [editing, setEditing] = useState(!profile);
  const [error, setError] = useState("");

  useEffect(() => {
    if (profile) {
      setUsername(profile.username);
      setEditing(false);
    }
  }, [profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!/^[a-zA-Z0-9_-]{2,32}$/.test(trimmed)) {
      setError("Use 2-32 letters, numbers, underscores, or hyphens.");
      return;
    }
    setError("");
    await onJoin(trimmed, language);
    setEditing(false);
  };

  if (profile && !editing) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#787774]">
              Reader
            </p>
            <p className="text-sm font-semibold text-[#191919]">
              @{profile.username}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded border border-[#E9E9E7] bg-white px-2 py-1 text-[11px] font-medium text-[#787774] transition hover:bg-[#F7F6F3] hover:text-[#191919]"
          >
            Edit
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <StatTile label="Books" value={String(profile.books_read)} />
          <StatTile label="Recall" value={`${profile.recall_accuracy}%`} />
          <StatTile label="Streak" value={`${profile.streak_days}d`} />
          <StatTile label="Verified" value={String(profile.verified_sessions)} />
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <label className="block text-[11px] font-medium uppercase tracking-wider text-[#787774]">
        Username (anonymous)
      </label>
      <input
        type="text"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="e.g. night_reader_42"
        className="w-full rounded-md border border-[#E9E9E7] bg-white px-2.5 py-1.5 text-sm text-[#191919] placeholder-[#A5A4A0] outline-none focus:border-[#191919]"
      />
      {error && <p className="text-[11px] text-red-600">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={loading}
          className="flex-1 rounded-md bg-[#191919] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#2f2f2f] disabled:opacity-50"
        >
          {loading ? "Saving..." : profile ? "Update" : "Join Arena"}
        </button>
        {profile && (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-md border border-[#E9E9E7] bg-white px-2.5 py-1.5 text-xs text-[#787774] hover:bg-[#F7F6F3]"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-[#E9E9E7] bg-white px-2.5 py-1.5">
      <div className="text-sm font-semibold tabular-nums text-[#191919]">
        {value}
      </div>
      <div className="text-[10px] text-[#787774]">{label}</div>
    </div>
  );
}
