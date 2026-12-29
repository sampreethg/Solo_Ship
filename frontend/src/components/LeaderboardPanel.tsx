"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Award, Crown, Medal } from "lucide-react";
import { LeaderboardEntry, LeaderboardResponse } from "@/lib/api";

interface Props {
  tab: "book" | "overall";
  onTabChange: (tab: "book" | "overall") => void;
  bookBoard: LeaderboardResponse | null;
  overallBoard: LeaderboardResponse | null;
  currentUsername?: string;
  darkMode?: boolean;
}

const AVATAR_TONES = [
  "bg-indigo-600 text-white",
  "bg-emerald-600 text-white",
  "bg-amber-600 text-white",
  "bg-sky-600 text-white",
  "bg-rose-600 text-white",
  "bg-violet-600 text-white",
];

function getInitials(username: string): string {
  return username.replace(/^@/, "").slice(0, 2).toUpperCase() || "--";
}

function getAvatarTone(username: string): string {
  const clean = username.replace(/^@/, "").toLowerCase();
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function LeaderboardPanel({
  tab,
  onTabChange,
  bookBoard,
  overallBoard,
  currentUsername,
  darkMode = false,
}: Props) {
  const pathname = usePathname();
  const isOnLeaderboardsPage = pathname === "/leaderboards";

  const active = tab === "overall" ? overallBoard : bookBoard;
  const podium = (active?.podium || []).filter((e) => e.score > 0);
  const entries = active?.entries || [];
  const hasRankedLeaders = podium.length > 0;

  const first = podium[0];
  const second = podium[1];
  const third = podium[2];

  const cardBg = darkMode
    ? "bg-[#111115] border-zinc-800/80 text-zinc-100"
    : "bg-white border-zinc-200/80 text-zinc-900";
  const mutedText = darkMode ? "text-zinc-400" : "text-zinc-500";
  const tableHead = darkMode
    ? "bg-zinc-950/60 text-zinc-400 border-zinc-800/80"
    : "bg-zinc-50 text-zinc-500 border-zinc-200/80";

  return (
    <div className="space-y-4">
      {/* Podium Card */}
      <div className={`rounded-2xl border p-5 ${cardBg}`}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold tracking-tight">
            Top 3 - {tab === "overall" ? "Overall Ranking" : "Book Ranking"}
          </h3>
          {!isOnLeaderboardsPage && (
            <Link
              href="/leaderboards"
              className="whitespace-nowrap text-xs font-medium text-indigo-600 transition hover:text-indigo-500 dark:text-indigo-400"
            >
              Full Board
            </Link>
          )}
        </div>

        <div className="grid grid-cols-3 items-end gap-2.5 pt-1">
          <PodiumCard entry={second} place={2} delay={0.08} darkMode={darkMode} />
          <PodiumCard entry={first} place={1} delay={0.18} darkMode={darkMode} />
          <PodiumCard entry={third} place={3} delay={0.12} darkMode={darkMode} />
        </div>

        {!hasRankedLeaders && entries.length > 0 && (
          <p className={`mt-3 text-center text-[11px] ${mutedText}`}>
            Complete a recall check to claim a podium spot.
          </p>
        )}
      </div>

      {/* Leaderboard Table Card */}
      <div className={`rounded-2xl border p-5 ${cardBg}`}>
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold tracking-tight">
            Leaderboards
          </h3>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums ${
              darkMode
                ? "border-zinc-800 bg-zinc-950 text-zinc-400"
                : "border-zinc-200 bg-zinc-50 text-zinc-500"
            }`}
          >
            {entries.length} {entries.length === 1 ? "reader" : "readers"}
          </span>
        </div>

        {/* Sliding Segmented Per Book / Overall Toggle */}
        <div
          className={`relative mb-4 grid grid-cols-2 rounded-xl border p-0.5 text-xs font-medium ${
            darkMode
              ? "border-zinc-800 bg-zinc-950"
              : "border-zinc-200 bg-zinc-100"
          }`}
        >
          {(["book", "overall"] as const).map((t) => {
            const selected = tab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => onTabChange(t)}
                className={`relative z-10 rounded-lg py-1.5 transition-colors ${
                  selected ? "text-white" : mutedText
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="lb-tab-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 -z-10 rounded-lg bg-zinc-900 shadow-sm dark:bg-indigo-600"
                  />
                )}
                {t === "book" ? "Per Book" : "Overall"}
              </button>
            );
          })}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className={`border-b text-[11px] font-medium ${tableHead}`}>
                <th className="px-2.5 py-2 font-medium">#</th>
                <th className="px-2.5 py-2 font-medium">Avatar</th>
                <th className="px-2.5 py-2 font-medium">Username</th>
                <th className="px-2.5 py-2 text-right font-medium">Accuracy</th>
                <th className="px-2.5 py-2 text-right font-medium">Score</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${darkMode ? "divide-zinc-800/80" : "divide-zinc-100"}`}>
              {entries.map((entry, idx) => {
                const isMe = currentUsername && entry.username === currentUsername;
                const isScored = entry.score > 0;
                return (
                  <motion.tr
                    key={entry.username}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.03, duration: 0.22 }}
                    className={`transition-colors ${
                      isMe
                        ? darkMode
                          ? "bg-indigo-950/35"
                          : "bg-indigo-50/70"
                        : darkMode
                        ? "hover:bg-zinc-900/80"
                        : "hover:bg-zinc-50"
                    }`}
                  >
                    <td className={`px-2.5 py-2.5 font-medium tabular-nums ${mutedText}`}>
                      {isScored ? entry.rank : "—"}
                    </td>
                    <td className="px-2.5 py-2.5">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold ${getAvatarTone(entry.username)}`}
                      >
                        {getInitials(entry.username)}
                      </span>
                    </td>
                    <td className="px-2.5 py-2.5 font-medium">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate">@{entry.username}</span>
                        {isMe && (
                          <span className="shrink-0 rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-600 dark:text-indigo-300">
                            You
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={`px-2.5 py-2.5 text-right tabular-nums ${isScored ? "" : mutedText}`}>
                      {entry.recall_accuracy}%
                    </td>
                    <td
                      className={`px-2.5 py-2.5 text-right font-semibold tabular-nums ${
                        isScored
                          ? "text-indigo-600 dark:text-indigo-300"
                          : darkMode
                          ? "text-zinc-500"
                          : "text-zinc-400"
                      }`}
                    >
                      {entry.score}
                    </td>
                  </motion.tr>
                );
              })}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={5} className={`px-2.5 py-8 text-center ${mutedText}`}>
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
  delay,
  darkMode,
}: {
  entry?: LeaderboardEntry;
  place: 1 | 2 | 3;
  delay: number;
  darkMode: boolean;
}) {
  const isFirst = place === 1;
  const isEmpty = !entry;

  const wrap = isFirst
    ? darkMode
      ? "border-amber-500/40 bg-amber-500/10 py-4 shadow-[0_8px_24px_-12px_rgba(245,158,11,0.3)]"
      : "border-amber-200 bg-amber-50/80 py-4 shadow-[0_8px_20px_-12px_rgba(217,119,6,0.24)]"
    : darkMode
    ? "border-zinc-800 bg-zinc-950/60 py-3"
    : "border-zinc-200/80 bg-zinc-50 py-3";

  const avatar = isEmpty
    ? darkMode
      ? "border border-dashed border-zinc-700 bg-transparent text-zinc-500"
      : "border border-dashed border-zinc-300 bg-transparent text-zinc-400"
    : isFirst
    ? "bg-amber-400 text-amber-950"
    : place === 2
    ? darkMode
      ? "bg-zinc-700 text-zinc-100"
      : "bg-zinc-200 text-zinc-800"
    : darkMode
    ? "bg-orange-500/30 text-orange-100"
    : "bg-orange-100 text-orange-900";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, type: "spring", stiffness: 260, damping: 22 }}
      whileHover={{ y: -3 }}
      className={`flex flex-col items-center rounded-xl border px-2 text-center ${wrap}`}
    >
      <div className="mb-1.5 flex h-5 items-center justify-center" aria-hidden="true">
        {isFirst ? (
          <Crown className="h-4 w-4 text-amber-500" />
        ) : place === 2 ? (
          <Medal className="h-4 w-4 text-zinc-400" />
        ) : (
          <Award className="h-4 w-4 text-orange-400" />
        )}
      </div>
      <div
        className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${avatar}`}
      >
        {entry ? getInitials(entry.username) : `#${place}`}
      </div>
      <p className="mt-2 w-full truncate text-[11px] font-semibold">
        {entry ? `@${entry.username}` : "Open"}
      </p>
      {entry ? (
        <>
          <p className={`text-[10px] tabular-nums ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
            {entry.recall_accuracy}% acc
          </p>
          <p className="mt-0.5 text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-300">
            {entry.score} pts
          </p>
        </>
      ) : (
        <p className={`mt-0.5 text-[10px] ${darkMode ? "text-zinc-500" : "text-zinc-400"}`}>
          No score yet
        </p>
      )}
    </motion.div>
  );
}
