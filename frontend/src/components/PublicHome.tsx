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
    <div className="relative min-h-screen overflow-x-clip bg-[#09090B] text-white">
      {/* Full-Page Fixed Looping Background Video */}
      <video
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover opacity-70"
      >
        <source src="/hero-bg.mp4" type="video/mp4" />
      </video>

      {/* Dark Charcoal-to-Indigo Scrim over Full Page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#09090B]/70 via-[#0F0F12]/60 to-[#1E1B4B]/78"
      />

      <FloatingParticles className="fixed inset-0 z-0" />

      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#09090B]/55 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3">
          <Link href="/" className="group flex items-center gap-2.5">
            <motion.div whileHover={{ rotate: -6, scale: 1.06 }} transition={{ type: "spring", stiffness: 360 }}>
              <ShelfMindLogo size={32} />
            </motion.div>
            <div>
              <div className="text-sm font-bold leading-none tracking-tight text-white">
                ShelfMind
              </div>
              <div className="mt-0.5 text-[10px] text-zinc-300">Read · Recall · Rise</div>
            </div>
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              Sign In
            </Link>
            <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
              <Link
                href="/login"
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
              >
                Create Account <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </motion.div>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl space-y-20 px-5 py-16 sm:py-24">
        {/* Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl space-y-5"
        >
          <motion.span
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-indigo-100 backdrop-blur-md"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Zero PII · Username-only reading arena
          </motion.span>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="text-4xl font-extrabold leading-tight tracking-tight drop-shadow sm:text-6xl"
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
            className="text-sm leading-relaxed text-zinc-200 drop-shadow sm:text-base"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-950/50 transition hover:bg-indigo-500"
              >
                Create Account <ArrowRight className="h-4 w-4" />
              </Link>
            </motion.div>
            <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
              >
                <Trophy className="h-4 w-4" /> Sign In
              </Link>
            </motion.div>
          </motion.div>
        </motion.section>

        {/* Who It's For */}
        <section className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              Who is it for?
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight drop-shadow sm:text-3xl">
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
                <TiltCard className="h-full rounded-2xl border border-white/15 bg-black/40 p-5 shadow-lg backdrop-blur-md transition-colors hover:border-indigo-400/50 hover:bg-black/55">
                  <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-bold text-white">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-200/90">{desc}</p>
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
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
              How to use ShelfMind
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight drop-shadow sm:text-3xl">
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
                className="flex gap-4 rounded-2xl border border-white/15 bg-black/40 p-5 shadow-lg backdrop-blur-md transition-colors hover:border-indigo-400/40 hover:bg-black/55"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-xs font-extrabold tabular-nums text-white shadow">
                  {item.step}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-200/90">{item.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10 bg-[#09090B]/40 py-6 text-center text-xs text-zinc-300 backdrop-blur-sm">
        ShelfMind · Read · Recall · Rise · Built for the Sarvam Year-End Hackathon
      </footer>
    </div>
  );
}
