"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Headphones,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { ShelfMindLogo } from "@/components/ShelfMindLogo";
import { FloatingParticles, TiltCard } from "@/components/MotionPrimitives";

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
    desc: "Open public-domain classics in My Library or upload a PDF via Sarvam Document AI.",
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
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3">
          <Link href="/" className="group flex items-center gap-2.5">
            <motion.div whileHover={{ rotate: -6, scale: 1.06 }} transition={{ type: "spring", stiffness: 360 }}>
              <ShelfMindLogo size={32} />
            </motion.div>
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
            <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
              <Link
                href="/login"
                className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800"
              >
                Create Account <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </motion.div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-16 px-5 py-10 sm:py-14">
        {/* Video Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-[#0F0F12] p-8 text-white shadow-[0_24px_60px_rgba(24,24,27,0.22)] sm:p-14"
        >
          {/* Full-bleed looping background video */}
          <video
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
          >
            <source src="/hero-bg.mp4" type="video/mp4" />
          </video>

          {/* Subtle monochrome-to-indigo scrim for crisp readability */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0F0F12]/85 via-[#18181B]/72 to-[#312E81]/68"
          />

          <FloatingParticles />

          <div className="relative z-10 max-w-2xl space-y-5">
            <motion.span
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-indigo-100 backdrop-blur-sm"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> Zero PII · Username-only reading arena
            </motion.span>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.5 }}
              className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl"
            >
              Read more books.{" "}
              <span className="bg-gradient-to-r from-indigo-300 via-white to-indigo-200 bg-clip-text text-transparent">
                Actually remember them.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.28 }}
              className="text-sm leading-relaxed text-zinc-200 sm:text-base"
            >
              ShelfMind is a distraction-free reading and active-recall platform powered by Sarvam AI.
              Listen in your preferred language, verify what you learned with citations, and compete
              fairly with friends.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.36 }}
              className="flex flex-wrap items-center gap-3 pt-2"
            >
              <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.96 }}>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-900/40 transition hover:bg-indigo-500"
                >
                  Create Account <ArrowRight className="h-4 w-4" />
                </Link>
              </motion.div>
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  <Trophy className="h-4 w-4" /> Sign In
                </Link>
              </motion.div>
            </motion.div>
          </div>
        </motion.section>

        {/* Who It's For */}
        <section className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Who is it for?
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              Built for anyone who wants to retain what they read
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WHO_CARDS.map(({ icon: Icon, title, desc }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ delay: i * 0.08, duration: 0.4 }}
              >
                <TiltCard className="h-full rounded-2xl border border-slate-200 bg-slate-50/70 p-5 shadow-sm transition-colors hover:border-indigo-300 hover:bg-white hover:shadow-md">
                  <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-bold">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{desc}</p>
                </TiltCard>
              </motion.div>
            ))}
          </div>
        </section>

        {/* How to Use It */}
        <section className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              How to use ShelfMind
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              Four simple steps from page one to the podium
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {HOW_STEPS.map((item, i) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, x: i % 2 === 0 ? -16 : 16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ delay: i * 0.08, duration: 0.4 }}
                whileHover={{ y: -3 }}
                className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-xs font-extrabold tabular-nums text-white">
                  {item.step}
                </div>
                <div>
                  <h3 className="text-sm font-bold">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              </motion.div>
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
