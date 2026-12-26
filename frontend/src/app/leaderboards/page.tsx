"use client";

import React, { useEffect, useState } from "react";
import { api, LeaderboardResponse } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { LeaderboardPanel } from "@/components/LeaderboardPanel";
import { useApp } from "@/components/AppProvider";

export default function LeaderboardsPage() {
  const { books, profile, darkMode } = useApp();
  const [tab, setTab] = useState<"book" | "overall">("overall");
  const [bookId, setBookId] = useState(books[0]?.book_id || "");
  const [bookBoard, setBookBoard] = useState<LeaderboardResponse | null>(null);
  const [overallBoard, setOverallBoard] = useState<LeaderboardResponse | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [overall, perBook] = await Promise.all([
          api.getOverallLeaderboard(),
          bookId ? api.getBookLeaderboard(bookId) : Promise.resolve(null),
        ]);
        setOverallBoard(overall);
        if (perBook) setBookBoard(perBook);
      } catch {
        // Offline fallback state
      }
    })();
  }, [bookId]);

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl">
        <PageHeader
          title="Leaderboards"
          subtitle="Scale-aware rankings balancing recall quality and book depth."
          darkMode={darkMode}
          action={
            tab === "book" ? (
              <select
                value={bookId}
                onChange={(e) => setBookId(e.target.value)}
                className={`rounded-xl border px-3 py-2 text-xs font-medium outline-none ${
                  darkMode
                    ? "border-slate-700 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-800 shadow-sm"
                }`}
              >
                {books.map((b) => (
                  <option key={b.book_id} value={b.book_id}>
                    {b.title}
                  </option>
                ))}
              </select>
            ) : undefined
          }
        />

        <LeaderboardPanel
          tab={tab}
          onTabChange={setTab}
          bookBoard={bookBoard}
          overallBoard={overallBoard}
          currentUsername={profile.username}
          darkMode={darkMode}
        />
      </div>
    </AppShell>
  );
}
