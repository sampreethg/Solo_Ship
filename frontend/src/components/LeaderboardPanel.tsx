"use client";

import React from "react";
import { LeaderboardEntry, LeaderboardResponse } from "@/lib/api";

interface Props {
  tab: "book" | "overall";
  onTabChange: (tab: "book" | "overall") => void;
  bookBoard: LeaderboardResponse | null;
  overallBoard: LeaderboardResponse | null;
  currentUsername?: string;
  darkMode?: boolean;
}

export function LeaderboardPanel({
  tab,
  onTabChange,
  bookBoard,
  overallBoard,
  currentUsername,
  darkMode = false,
}: Props) {
  const active = tab === "overall" ? overallBoard : bookBoard;
  const podium = active?.podium || [];
  const entries = active?.entries || [];

  const first = podium.find((e) => e.rank === 1);
  const second = podium.find((e) => e.rank === 2);
  const third = podium.find((e) => e.rank === 3);

  const cardBg = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/70 text-slate-900";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-500";
  const tableHead = darkMode
    ? "bg-slate-800/70 text-slate-300 border-slate-800"
    : "bg-[#F6F7FC] text-slate-500 border-slate-200/80";

  return (
    <div className="space-y-4">
      {/* Podium Card */}
      <div className={`rounded-2xl border p-4 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[13px] font-bold tracking-tight">
            Top 3 - Overall Ranking
          </h3>
          <button
            type="button"
            onClick={() => onTabChange("overall")}
            className="text-[11px] font-semibold text-[#5B47C2] hover:underline dark:text-indigo-300"
          >
            View All →
          </button>
        </div>

        <div className="grid grid-cols-3 items-end gap-2 pt-1">
          <PodiumCard entry={second} place={2} darkMode={darkMode} />
          <PodiumCard entry={first} place={1} darkMode={darkMode} />
          <PodiumCard entry={third} place={3} darkMode={darkMode} />
        </div>
      </div>

      {/* Leaderboard Card */}
      <div className={`rounded-2xl border p-4 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[13px] font-bold tracking-tight">Leaderboards</h3>
          <button
            type="button"
            onClick={() => onTabChange(tab === "overall" ? "book" : "overall")}
            className="text-[11px] font-semibold text-[#5B47C2] hover:underline dark:text-indigo-300"
          >
            View All →
          </button>
        </div>

        {/* Segmented Per Book / Overall Toggle */}
        <div
          className={`mb-3 grid grid-cols-2 rounded-xl border p-0.5 text-[11px] font-semibold ${
            darkMode
              ? "border-slate-700 bg-slate-800"
              : "border-slate-200 bg-slate-100"
          }`}
        >
          <button
            type="button"
            onClick={() => onTabChange("book")}
            className={`rounded-lg py-1.5 transition ${
              tab === "book"
                ? "bg-zinc-900 text-white shadow-sm"
                : mutedText
            }`}
          >
            Per Book
          </button>
          <button
            type="button"
            onClick={() => onTabChange("overall")}
            className={`rounded-lg py-1.5 transition ${
              tab === "overall"
                ? "bg-zinc-900 text-white shadow-sm"
                : mutedText
            }`}
          >
            Overall
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className={`border-b text-[10px] uppercase tracking-wider ${tableHead}`}>
                <th className="px-2 py-2 font-semibold">#</th>
                <th className="px-2 py-2 font-semibold">Avatar</th>
                <th className="px-2 py-2 font-semibold">Username</th>
                <th className="px-2 py-2 text-right font-semibold">Accuracy</th>
                <th className="px-2 py-2 text-right font-semibold">Score</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${darkMode ? "divide-slate-800" : "divide-slate-100"}`}>
              {entries.map((entry) => {
                const isMe = currentUsername && entry.username === currentUsername;
                return (
                  <tr
                    key={entry.username}
                    className={
                      isMe
                        ? darkMode
                          ? "bg-indigo-950/50"
                          : "bg-indigo-50/70"
                        : darkMode
                        ? "hover:bg-slate-800/50"
                        : "hover:bg-slate-50"
                    }
                  >
                    <td className={`px-2 py-2 font-semibold tabular-nums ${mutedText}`}>
                      {entry.rank}
                    </td>
                    <td className="px-2 py-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-[10px] font-bold text-white">
                        {entry.username.slice(0, 1).toUpperCase()}
                      </span>
                    </td>
                    <td className="px-2 py-2 font-medium">
                      <span className="truncate">@{entry.username}</span>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {entry.recall_accuracy}%
                    </td>
                    <td className="px-2 py-2 text-right font-bold tabular-nums text-[#352972] dark:text-indigo-300">
                      {entry.score}
                    </td>
                  </tr>
                );
              })}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={5} className={`px-2 py-6 text-center ${mutedText}`}>
                    No rankings yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function PodiumCard({
  entry,
  place,
  darkMode,
}: {
  entry?: LeaderboardEntry;
  place: 1 | 2 | 3;
  darkMode: boolean;
}) {
  const isFirst = place === 1;
  const wrap =
    place === 1
      ? "border-amber-300 bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/40 dark:to-slate-900 py-3.5"
      : place === 2
      ? darkMode
        ? "border-slate-700 bg-slate-800/80 py-2.5"
        : "border-slate-200 bg-[#F7F8FC] py-2.5"
      : darkMode
      ? "border-orange-900/50 bg-orange-950/20 py-2.5"
      : "border-orange-200/80 bg-orange-50/40 py-2.5";

  const avatar =
    place === 1
      ? "bg-amber-400 text-amber-950"
      : place === 2
      ? "bg-slate-300 text-slate-800"
      : "bg-orange-300 text-orange-950";

  return (
    <div className={`flex flex-col items-center rounded-xl border px-1.5 text-center ${wrap}`}>
      <div className="mb-1 text-sm leading-none" aria-hidden="true">
        {isFirst ? "👑" : place === 2 ? "🥈" : "🥉"}
      </div>
      <div className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold shadow-sm ${avatar}`}>
        {entry ? entry.username.slice(0, 2).toUpperCase() : "--"}
      </div>
      <p className="mt-1.5 w-full truncate text-[11px] font-semibold">
        {entry ? entry.username : "Open"}
      </p>
      <p className={`text-[10px] tabular-nums ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
        {entry ? `${entry.recall_accuracy}% acc` : "—"}
      </p>
      <p className="mt-0.5 text-xs font-extrabold tabular-nums text-[#352972] dark:text-indigo-300">
        {entry ? `${entry.score} pts` : "—"}
      </p>
    </div>
  );
}
