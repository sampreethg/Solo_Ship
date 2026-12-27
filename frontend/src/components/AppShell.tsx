"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Flame, Menu, Moon, Sun, BookOpen, Target } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { useApp } from "./AppProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { profile, isAuthenticated, authChecked, updateUsername, darkMode, setDarkMode, offline } = useApp();
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState(profile.username);

  useEffect(() => {
    if (authChecked && !isAuthenticated) {
      router.replace("/login");
    }
  }, [authChecked, isAuthenticated, router]);

  if (!authChecked || !isAuthenticated) {
    return (
      <div className={`flex min-h-screen items-center justify-center ${darkMode ? "bg-zinc-950 text-zinc-400" : "bg-white text-slate-500"}`}>
        <p className="text-xs font-medium">Redirecting to login…</p>
      </div>
    );
  }

  const shellBg = darkMode
    ? "bg-zinc-950 text-zinc-100"
    : "bg-white text-slate-900";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUsername(input);
    setEditing(false);
  };

  return (
    <div className={`min-h-screen transition-colors ${shellBg}`}>
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex min-h-screen flex-col lg:pl-[220px]">
        {/* Top Bar */}
        <header
          className={`sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 backdrop-blur ${
            darkMode
              ? "border-zinc-800 bg-zinc-950/90"
              : "border-slate-200 bg-white/90"
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 hover:bg-slate-200/60 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-xs font-bold text-white shadow-sm dark:bg-indigo-600">
              {profile.username.slice(0, 2).toUpperCase()}
            </div>

            <div>
              {editing ? (
                <form onSubmit={handleSave} className="flex items-center gap-1.5">
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    className={`rounded-lg border px-2 py-0.5 text-xs outline-none ${
                      darkMode
                        ? "border-slate-700 bg-slate-900 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#352972] px-2.5 py-0.5 text-[11px] font-semibold text-white"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setInput(profile.username);
                    setEditing(true);
                  }}
                  className="text-left text-sm font-bold tracking-tight hover:opacity-80"
                  title="Edit anonymous username"
                >
                  Hey, {profile.username}!
                </button>
              )}
              <p className={`text-[11px] ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                Ready to continue your reading streak?
              </p>
            </div>

            {offline && (
              <span className="hidden rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 sm:inline-flex">
                Offline Preview
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Pill icon={<Flame className="h-3.5 w-3.5 text-orange-500" />} value={`${profile.streak_days}d`} darkMode={darkMode} />
            <Pill icon={<BookOpen className="h-3.5 w-3.5 text-indigo-500" />} value={String(profile.books_read)} darkMode={darkMode} />
            <Pill icon={<Target className="h-3.5 w-3.5 text-emerald-500" />} value={`${profile.recall_accuracy}%`} darkMode={darkMode} />
            {/* White / Black (Light / Dark) Segmented Toggle */}
            <div
              role="group"
              aria-label="Theme toggle"
              className={`ml-1 inline-flex items-center rounded-full border p-0.5 text-[11px] font-semibold transition-colors ${
                darkMode
                  ? "border-zinc-700 bg-zinc-900 text-zinc-400"
                  : "border-slate-200 bg-slate-100 text-slate-500"
              }`}
            >
              <button
                type="button"
                onClick={() => setDarkMode(false)}
                aria-pressed={!darkMode}
                title="Switch to White (Light) mode"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-all ${
                  !darkMode
                    ? "bg-white text-slate-900 shadow-sm"
                    : "hover:text-zinc-200"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Light</span>
              </button>
              <button
                type="button"
                onClick={() => setDarkMode(true)}
                aria-pressed={darkMode}
                title="Switch to Black (Dark) mode"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-all ${
                  darkMode
                    ? "bg-zinc-950 text-white shadow-sm"
                    : "hover:text-slate-900"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dark</span>
              </button>
            </div>
          </div>
        </header>

        <motion.main
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-5"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}

function Pill({
  icon,
  value,
  darkMode,
}: {
  icon: React.ReactNode;
  value: string;
  darkMode: boolean;
}) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold tabular-nums ${
        darkMode
          ? "border-slate-700 bg-slate-900 text-slate-100"
          : "border-slate-200 bg-white text-slate-800 shadow-sm"
      }`}
    >
      {icon}
      <span>{value}</span>
    </div>
  );
}
