"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BookOpen,
  Home,
  LogIn,
  LogOut,
  Settings,
  Swords,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { ShelfMindLogo } from "./ShelfMindLogo";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/library", label: "My Library", icon: BookOpen },
  { href: "/arena", label: "Arena", icon: Swords },
  { href: "/rooms", label: "Rooms", icon: Users },
  { href: "/leaderboards", label: "Leaderboards", icon: Trophy },
  { href: "/badges", label: "Badges", icon: Award },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  mobileOpen,
  onCloseMobile,
}: {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const pathname = usePathname();
  const { isAuthenticated, logout } = useApp();

  const content = (
    <div className="flex h-full flex-col justify-between bg-gradient-to-b from-[#18181B] to-[#0F0F12] p-4 text-zinc-100">
      <div className="space-y-6">
        {/* Branding */}
        <div className="flex items-center justify-between px-1 pt-1">
          <Link href="/" className="flex items-center gap-2.5" onClick={onCloseMobile}>
            <ShelfMindLogo size={36} className="shrink-0 shadow-sm" />
            <div>
              <div className="text-[15px] font-bold leading-none tracking-tight text-white">
                ShelfMind
              </div>
              <div className="mt-1 text-[10px] tracking-wide text-zinc-400">
                Read · Recall · Rise
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={onCloseMobile}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${
                  active
                    ? "bg-white/15 text-white shadow-sm"
                    : "text-zinc-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Auth Action + Quote Card */}
      <div className="space-y-2.5">
        {isAuthenticated ? (
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              logout();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/15 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Log out</span>
          </button>
        ) : (
          <Link
            href="/login"
            onClick={onCloseMobile}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Login / Register</span>
          </Link>
        )}

        <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm">
          <div className="mb-1.5 text-base" aria-hidden="true">
            📖
          </div>
          <p className="text-[11px] font-medium leading-relaxed text-zinc-300">
            A reader today...
            <br />A wiser you tomorrow.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[220px] lg:block">
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-[240px] max-w-[80vw] shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
