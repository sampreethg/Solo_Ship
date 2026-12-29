"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Flame, Menu, Moon, Sun, BookOpen, Target, Settings } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { useApp } from "./AppProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { profile, isAuthenticated, authChecked, darkMode, setDarkMode, offline } = useApp();

  useEffect(() => {
    if (authChecked && !isAuthenticated) {
      const search = typeof window !== "undefined" ? window.location.search : "";
      const target = `${pathname || "/"}${search}`;
      const nextParam = target && target !== "/" ? `?next=${encodeURIComponent(target)}` : "";
      router.replace(`/login${nextParam}`);
    }
  }, [authChecked, isAuthenticated, pathname, router]);

  if (!authChecked || !isAuthenticated) {
    return (
      <div
        className={`flex min-h-[100svh] items-center justify-center ${
          darkMode ? "bg-[#09090B] text-zinc-400" : "bg-[#FAFAFB] text-zinc-500"
        }`}
      >
        <p className="text-xs font-medium">Redirecting to login…</p>
      </div>
    );
  }

  const handleThemeSwitch = (
    nextDark: boolean,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (nextDark === darkMode) return;

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };

    if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDarkMode(nextDark);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(() => {
      setDarkMode(nextDark);
    });

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 1200,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    });
  };

  const shellBg = darkMode
    ? "bg-[#09090B] text-zinc-100"
    : "bg-[#FAFAFB] text-zinc-900";

  return (
    <div className={`min-h-[100svh] transition-colors ${shellBg}`}>
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex min-h-[100svh] flex-col lg:pl-[220px]">
        {/* Top Bar */}
        <header
          className={`layer-group sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 backdrop-blur-md sm:px-8 ${
            darkMode
              ? "border-zinc-800/80 bg-[#09090B]/85"
              : "border-zinc-200/80 bg-[#FAFAFB]/85"
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`rounded-lg p-1.5 transition lg:hidden ${
                darkMode ? "hover:bg-zinc-800" : "hover:bg-zinc-200/60"
              }`}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white ring-1 ring-inset ring-white/10 dark:bg-indigo-600">
              {profile.username.slice(0, 2).toUpperCase()}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tracking-tight">
                  Hey, @{profile.username}!
                </span>
                <Link
                  href="/settings"
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                    darkMode
                      ? "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900"
                  }`}
                  title="Account & reading preferences"
                >
                  <Settings className="h-2.5 w-2.5" />
                  <span>Preferences</span>
                </Link>
              </div>
              <p className={`text-[11px] ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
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
            {/* Light / Dark Segmented Toggle */}
            <div
              role="group"
              aria-label="Theme toggle"
              className={`ml-1 inline-flex items-center rounded-full border p-0.5 text-[11px] font-medium transition-colors ${
                darkMode
                  ? "border-zinc-800 bg-zinc-900 text-zinc-400"
                  : "border-zinc-200 bg-zinc-100 text-zinc-500"
              }`}
            >
              <button
                type="button"
                onClick={(e) => handleThemeSwitch(false, e)}
                aria-pressed={!darkMode}
                title="Switch to White (Light) mode"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-all ${
                  !darkMode
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "hover:text-zinc-200"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Light</span>
              </button>
              <button
                type="button"
                onClick={(e) => handleThemeSwitch(true, e)}
                aria-pressed={darkMode}
                title="Switch to Black (Dark) mode"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-all ${
                  darkMode
                    ? "bg-zinc-950 text-white shadow-sm"
                    : "hover:text-zinc-900"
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
          className="mx-auto w-full max-w-[1360px] flex-1 px-5 py-6 sm:px-8 sm:py-8"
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
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${
        darkMode
          ? "border-zinc-800 bg-zinc-900 text-zinc-100"
          : "border-zinc-200 bg-white text-zinc-800"
      }`}
    >
      {icon}
      <span>{value}</span>
    </div>
  );
}
