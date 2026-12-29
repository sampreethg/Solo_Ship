"use client";

import React, { useEffect, useState } from "react";
import { api, LeaderboardResponse } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { LeaderboardPanel } from "@/components/LeaderboardPanel";
import { useApp } from "@/components/AppProvider";

export default function LeaderboardsPage() {
  const { books, selectedBookId, isAuthenticated, profile, darkMode } = useApp();
  const [tab, setTab] = useState<"book" | "overall">("overall");
  const [bookId, setBookId] = useState(selectedBookId || books[0]?.book_id || "");
  const [bookBoard, setBookBoard] = useState<LeaderboardResponse | null>(null);
  const [overallBoard, setOverallBoard] = useState<LeaderboardResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!bookId && books.length > 0) {
      setBookId(selectedBookId || books[0].book_id);
    }
  }, [bookId, books, selectedBookId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    setErrorMsg("");
    (async () => {
      try {
        const [overallRes, perBookRes] = await Promise.allSettled([
          api.getOverallLeaderboard(),
          bookId ? api.getBookLeaderboard(bookId) : Promise.resolve(null),
        ]);
        if (overallRes.status === "fulfilled") {
          setOverallBoard(overallRes.value);
        } else {
          setErrorMsg(
            overallRes.reason instanceof Error
              ? overallRes.reason.message
              : "Could not load leaderboard rankings."
          );
        }
        if (perBookRes.status === "fulfilled" && perBookRes.value) {
          setBookBoard(perBookRes.value);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Could not load leaderboard rankings."
        );
      }
    })();
  }, [bookId, isAuthenticated]);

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

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300"
          >
            {errorMsg}
          </div>
        )}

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
