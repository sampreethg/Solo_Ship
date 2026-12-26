"use client";

import React from "react";
import { motion } from "framer-motion";
import { Lock } from "lucide-react";

export interface BadgeItem {
  id: string;
  title: string;
  requirement: string;
  earned: boolean;
  icon: React.ReactNode;
  accent: string;
}

export function AchievementCard({
  badge,
  darkMode = false,
}: {
  badge: BadgeItem;
  darkMode?: boolean;
}) {
  const cardBg = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/70 text-slate-900";

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ duration: 0.16 }}
      className={`rounded-2xl border p-5 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg} ${
        badge.earned ? "" : "opacity-65"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
            badge.earned
              ? badge.accent
              : darkMode
              ? "bg-slate-800 text-slate-500"
              : "bg-slate-100 text-slate-400"
          }`}
        >
          {badge.earned ? badge.icon : <Lock className="h-5 w-5" />}
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
            badge.earned
              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              : darkMode
              ? "bg-slate-800 text-slate-400"
              : "bg-slate-100 text-slate-500"
          }`}
        >
          {badge.earned ? "Earned" : "Locked"}
        </span>
      </div>

      <h3 className="mt-4 text-sm font-bold">{badge.title}</h3>
      <p className={`mt-1 text-xs leading-relaxed ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
        {badge.requirement}
      </p>
    </motion.div>
  );
}
