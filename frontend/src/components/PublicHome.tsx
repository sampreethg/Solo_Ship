"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Headphones, ShieldCheck, Sparkles, Trophy, Users } from "lucide-react";
import { ShelfMindLogo } from "@/components/ShelfMindLogo";

const WHO_CARDS = [
  {
    icon: BookOpen,
    title: "Daily Readers",
    desc: "Turn casual reading into a measurable habit with streaks and progress tracking.",
  },
  {
    icon: Sparkles,
    title: "Students & Self-Learners",
    desc: "Prove you actually remember chapters using grounded active-recall checks.",
  },
  {
    icon: Users,
    title: "Friends & Book Clubs",
    desc: "Create private reading rooms, share an invite link, and approve members yourself.",
  },
  {
    icon: Headphones,
    title: "Multilingual Listeners",
    desc: "Read in English and listen section-by-section in English, Hindi, or Tamil.",
  },
];

const HOW_STEPS = [
  {
    step: "01",
    title: "Pick an anonymous handle",
    desc: "Register with just a username and password. No email, phone number, or personal data required.",
  },
  {
    step: "02",
    title: "Choose a book & chapter",
    desc: "Open public-domain classics in My Library or ingest your own chapter excerpts.",
  },
  {
    step: "03",
    title: "Read or listen lazily",
    desc: "Read distraction-free, or tap Narrate to hear the section in English, Hindi, or Tamil via Sarvam Bulbul.",
  },
  {
    step: "04",
    title: "Prove recall & rise",
    desc: "Answer grounded questions graded with citations by Sarvam 105B and climb Per-Book, Overall, or Room leaderboards.",
  },
];

export function PublicHome() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <ShelfMindLogo size={32} />
            <div>
              <div className="text-sm font-bold leading-none tracking-tight">ShelfMind</div>
              <div className="mt-0.5 text-[10px] text-slate-500">Read · Recall · Rise</div>
            </div>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Sign In
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
            >
              Create Account <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-16 px-5 py-14">
        <section className="rounded-3xl bg-gradient-to-br from-[#18181B] via-[#27272A] to-[#312E81] p-8 text-white sm:p-12">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-indigo-100">
              <ShieldCheck className="h-3.5 w-3.5" /> Zero PII · Username-only reading arena
            </span>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Read more books. Actually remember them.
            </h1>
            <p className="text-sm leading-relaxed text-zinc-200 sm:text-base">
              ShelfMind is a distraction-free reading and active-recall platform powered by Sarvam AI.
              Listen in your preferred language, verify what you learned with citations, and compete
              fairly with friends.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-500"
              >
                Create Account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <Trophy className="h-4 w-4" /> Sign In
              </Link>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Who is it for?
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              Built for anyone who wants to retain what they read
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WHO_CARDS.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5 transition hover:border-indigo-200 hover:bg-white hover:shadow-sm"
              >
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold">{title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              How to use ShelfMind
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              Four simple steps from page one to the podium
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {HOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-xs font-extrabold tabular-nums text-white">
                  {item.step}
                </div>
                <div>
                  <h3 className="text-sm font-bold">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        ShelfMind · Read · Recall · Rise · Built for the Sarvam Year-End Hackathon
      </footer>
    </div>
  );
}
