"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Flame,
  Headphones,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { AchievementCard, BadgeItem } from "@/components/AchievementCard";
import { useApp } from "@/components/AppProvider";
import { api } from "@/lib/api";

export default function BadgesPage() {
  const { profile, books, isAuthenticated, usedNativeNarration, darkMode } = useApp();
  const [inTopDecile, setInTopDecile] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || profile.verified_sessions < 1) {
      setInTopDecile(false);
      return;
    }
    let cancelled = false;
    api
      .getOverallLeaderboard()
      .then((board) => {
        if (cancelled || !board.total_readers) return;
        const entry = board.entries.find((e) => e.username === profile.username);
        const cutoff = Math.max(1, Math.ceil(board.total_readers * 0.1));
        setInTopDecile(Boolean(entry && entry.rank <= cutoff && entry.score > 0));
      })
      .catch(() => {
        if (!cancelled) setInTopDecile(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, profile.username, profile.verified_sessions]);

  const hasReadSection =
    books.some((b) => b.sectionsViewed >= 1 || b.verifiedSessions >= 1) ||
    profile.books_read >= 1 ||
    profile.verified_sessions >= 1;

  const hasSharpRecall =
    profile.recall_accuracy >= 85 ||
    books.some((b) => b.verifiedSessions >= 1 && b.recallAccuracy >= 85);

  const hasDeepBook = books.some(
    (b) => b.page_count >= 250 && b.verifiedSessions >= 3
  );

  const badges: BadgeItem[] = [
    {
      id: "first-chapter",
      title: "First Chapter",
      requirement: "Complete your first reading section.",
      earned: hasReadSection,
      icon: <BookOpen className="h-5 w-5" />,
      accent: "bg-indigo-500/15 text-[#352972] dark:text-indigo-300",
    },
    {
      id: "sharp-recall",
      title: "Sharp Recall",
      requirement: "Score 85% or higher on a recall check.",
      earned: hasSharpRecall,
      icon: <Target className="h-5 w-5" />,
      accent: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    },
    {
      id: "week-streak",
      title: "Steady Reader",
      requirement: "Maintain a 7-day continuous reading streak.",
      earned: profile.streak_days >= 7,
      icon: <Flame className="h-5 w-5" />,
      accent: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    },
    {
      id: "verified-mind",
      title: "Verified Mind",
      requirement: "Log 5 verified active-recall sessions.",
      earned: profile.verified_sessions >= 5,
      icon: <ShieldCheck className="h-5 w-5" />,
      accent: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    },
    {
      id: "polyglot",
      title: "Native Listener",
      requirement: "Listen to a chapter narrated in Tamil or Hindi.",
      earned: usedNativeNarration,
      icon: <Headphones className="h-5 w-5" />,
      accent: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    },
    {
      id: "podium",
      title: "Top 10% Reader",
      requirement: "Reach the top decile on the overall leaderboard.",
      earned: inTopDecile,
      icon: <Trophy className="h-5 w-5" />,
      accent: "bg-amber-400/20 text-amber-700 dark:text-amber-300",
    },
    {
      id: "deep-dive",
      title: "Deep Thinker",
      requirement: "Complete 3 recall checks on a 250+ page book.",
      earned: hasDeepBook,
      icon: <Sparkles className="h-5 w-5" />,
      accent: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300",
    },
    {
      id: "iron-streak",
      title: "Iron Streak",
      requirement: "Maintain a 30-day reading streak.",
      earned: profile.streak_days >= 30,
      icon: <Zap className="h-5 w-5" />,
      accent: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
    },
  ];

  const earnedCount = badges.filter((b) => b.earned).length;

  return (
    <AppShell>
      <PageHeader
        title="Badges"
        subtitle={`${earnedCount} of ${badges.length} achievements unlocked`}
        darkMode={darkMode}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {badges.map((b) => (
          <AchievementCard key={b.id} badge={b} darkMode={darkMode} />
        ))}
      </div>
    </AppShell>
  );
}
