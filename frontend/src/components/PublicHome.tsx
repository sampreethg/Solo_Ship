"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  FileUp,
  Headphones,
  Lock,
  Scale,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { ShelfMindLogo } from "@/components/ShelfMindLogo";
import { AudioWave, FloatingParticles, TiltCard } from "@/components/MotionPrimitives";
import { PUBLIC_BOOKS, REPO_URL, SITE_FAQS } from "@/lib/seo";

const AUDIENCE_BENTO = [
  {
    icon: BookOpen,
    tag: "Habit",
    title: "Daily Readers",
    desc: "Build a consistent reading cadence with distraction-free sections, streaks, and visible progress.",
    span: "lg:col-span-7",
  },
  {
    icon: Sparkles,
    tag: "Retention",
    title: "Students & Self-Learners",
    desc: "Move past passive highlighting. Test comprehension with citation-backed active recall.",
    span: "lg:col-span-5",
  },
  {
    icon: Users,
    tag: "Social",
    title: "Friends & Book Clubs",
    desc: "Open private reading rooms, share an invite link, and approve who enters the leaderboard.",
    span: "lg:col-span-5",
  },
  {
    icon: Headphones,
    tag: "Multilingual",
    title: "Audio-First Listeners",
    desc: "Read in English and listen section-by-section across all 11 Sarvam AI languages via Bulbul v3.",
    span: "lg:col-span-7",
  },
];

const JOURNEY_STEPS = [
  {
    num: "01",
    phase: "Read",
    title: "Focus on one section at a time",
    desc: "Open public-domain classics or extract chapters from any PDF with Sarvam Document AI. Clean typography, adjustable scale, zero clutter.",
    accent: "from-zinc-100/15 to-transparent",
  },
  {
    num: "02",
    phase: "Recall",
    title: "Prove what you actually retained",
    desc: "Sarvam 105B generates grounded questions straight from the passage you just finished, graded with source citations and Prism calibration.",
    accent: "from-indigo-500/20 to-transparent",
  },
  {
    num: "03",
    phase: "Rise",
    title: "Compete fairly with depth, not volume",
    desc: "Scale-aware scoring rewards strong recall quality across both short essays and long classics — on Per-Book, Overall, and Room leaderboards.",
    accent: "from-indigo-400/25 to-transparent",
  },
];

const CAPABILITIES = [
  {
    icon: FileUp,
    title: "Document AI Ingestion",
    desc: "Upload a PDF to extract clean chapters. The raw file is discarded after extraction.",
    label: "Document AI",
  },
  {
    icon: Headphones,
    title: "Lazy Multilingual Audio",
    desc: "Translate and narrate individual sections across 11 Indian languages and English, cached privately via signed URLs.",
    label: "Bulbul v3",
    extra: <AudioWave active />,
  },
  {
    icon: Scale,
    title: "Calibrated Confidence",
    desc: "Difficulty and recall confidence checks powered by Sarvam Prism keep sessions fair and verifiable.",
    label: "Sarvam Prism",
  },
  {
    icon: Lock,
    title: "Zero-PII Privacy",
    desc: "Username and password only. No email addresses, no phone numbers, and rate-limited section delivery.",
    label: "Privacy First",
  },
];

export function PublicHome() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#070709] text-zinc-100">
      {/* Full-page cinematic looping background video */}
      <video
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full -scale-x-100 object-cover object-center opacity-55"
      >
        <source src="/hero-bg.mp4" type="video/mp4" />
      </video>

      {/* Layered obsidian vignette & subtle electric-indigo ambient scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_top,rgba(49,46,129,0.28),transparent_58%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#070709]/80 via-[#09090B]/70 to-[#070709]/92"
      />

      {/* Subtle ambient drifting glow */}
      <motion.div
        aria-hidden="true"
        animate={{ x: [0, 40, 0], y: [0, -24, 0], opacity: [0.16, 0.28, 0.16] }}
        transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none fixed -top-32 left-1/2 z-0 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-indigo-600 blur-[120px]"
      />

      <FloatingParticles className="fixed inset-0 z-0 opacity-60" />

      {/* Minimal Floating Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#070709]/65 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-8 md:px-10 lg:px-12 xl:px-16">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5 sm:gap-3">
            <motion.div
              whileHover={{ rotate: -5, scale: 1.05 }}
              transition={{ type: "spring", stiffness: 360, damping: 20 }}
            >
              <ShelfMindLogo size={30} />
            </motion.div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-sm font-semibold tracking-tight text-white">
                ShelfMind
              </span>
              <span className="hidden text-[11px] tracking-wide text-zinc-500 sm:inline">
                Read · Recall · Rise
              </span>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <Link
              href="/login"
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white sm:px-3.5"
            >
              Sign in
            </Link>
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/login?mode=register"
                className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 sm:gap-1.5 sm:px-3.5"
              >
                <span className="whitespace-nowrap">Create account</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            </motion.div>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-[1600px] px-4 sm:px-8 md:px-10 lg:px-12 xl:px-16">
        {/* HERO */}
        <section className="flex min-h-[calc(100svh-64px)] flex-col justify-center py-12 sm:py-16 lg:py-20">
          <div className="max-w-4xl">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[10px] font-medium text-zinc-300 backdrop-blur-md sm:mb-6 sm:px-3.5 sm:text-[11px]"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
              <span>Anonymous reading arena · Powered by Sarvam AI</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="font-display text-[clamp(2.15rem,5.2vw,4.75rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-white"
            >
              Read more books.
              <br />
              <span className="bg-gradient-to-r from-indigo-300 via-white to-zinc-300 bg-clip-text text-transparent">
                Actually remember them.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.22, duration: 0.55 }}
              className="mt-5 max-w-xl text-[clamp(0.95rem,1.25vw,1.125rem)] leading-relaxed text-zinc-300/90 sm:mt-6"
            >
              A quiet, focused reading workspace with multilingual narration,
              citation-backed recall checks, and private rooms built to reward
              real understanding.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.34, duration: 0.5 }}
              className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5"
            >
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }} className="w-full sm:w-auto">
                <Link
                  href="/login?mode=register"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-6 py-3.5 text-sm font-semibold text-white shadow-[0_0_32px_rgba(99,102,241,0.35)] transition hover:bg-indigo-400 sm:w-auto"
                >
                  Start reading free
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </motion.div>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} className="w-full sm:w-auto">
                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-6 py-3.5 text-sm font-medium text-zinc-100 backdrop-blur-md transition hover:border-white/30 hover:bg-white/[0.1] sm:w-auto"
                >
                  <Trophy className="h-4 w-4 text-indigo-300" />
                  Sign in to arena
                </Link>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* READ -> RECALL -> RISE */}
        <section className="py-12 sm:py-16 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
            className="mb-8 max-w-xl sm:mb-10"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-400">
              How it works
            </p>
            <h2 className="font-display mt-2 text-[clamp(1.6rem,3vw,2.5rem)] font-semibold tracking-tight text-white">
              Read. Recall. Rise.
            </h2>
          </motion.div>

          <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Subtle connecting rail on desktop */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-10 right-10 top-12 hidden h-px bg-gradient-to-r from-white/10 via-indigo-400/40 to-white/10 lg:block"
            />
            {JOURNEY_STEPS.map((item, i) => (
              <motion.div
                key={item.phase}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ delay: i * 0.1, duration: 0.45 }}
                whileHover={{ y: -4 }}
                className="group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0B0B10]/70 p-6 backdrop-blur-xl transition-colors hover:border-indigo-400/40"
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b ${item.accent}`}
                />
                <div className="relative">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-8 items-center rounded-full border border-white/15 bg-black/50 px-3 text-[11px] font-semibold tabular-nums text-zinc-200">
                      {item.num}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-300">
                      {item.phase}
                    </span>
                  </div>
                  <h3 className="font-display mt-6 text-lg font-semibold tracking-tight text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
                    {item.desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* AUDIENCE BENTO GRID */}
        <section className="py-12 sm:py-16 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
            className="mb-8 max-w-xl sm:mb-10"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-400">
              Built for
            </p>
            <h2 className="font-display mt-2 text-[clamp(1.6rem,3vw,2.5rem)] font-semibold tracking-tight text-white">
              Designed for readers who want ideas to stick
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
            {AUDIENCE_BENTO.map(({ icon: Icon, tag, title, desc, span }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ delay: i * 0.07, duration: 0.45 }}
                className={span}
              >
                <TiltCard className="group flex h-full flex-col justify-between rounded-2xl border border-white/[0.1] bg-[#0B0B10]/68 p-7 backdrop-blur-xl transition-colors hover:border-indigo-400/45 hover:bg-[#101018]/80">
                  <div className="flex items-center justify-between">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-indigo-300 transition-colors group-hover:border-indigo-400/40 group-hover:bg-indigo-500/15">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                      {tag}
                    </span>
                  </div>
                  <div className="mt-8">
                    <h3 className="font-display text-lg font-semibold tracking-tight text-white">
                      {title}
                    </h3>
                    <p className="mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
                      {desc}
                    </p>
                  </div>
                </TiltCard>
              </motion.div>
            ))}
          </div>
        </section>

        {/* CAPABILITIES SHOWCASE */}
        <section className="py-12 sm:py-16 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
            className="mb-8 max-w-xl sm:mb-10"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-400">
              Platform
            </p>
            <h2 className="font-display mt-2 text-[clamp(1.6rem,3vw,2.5rem)] font-semibold tracking-tight text-white">
              Thoughtful AI under the hood
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {CAPABILITIES.map(({ icon: Icon, title, desc, label, extra }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ delay: i * 0.08, duration: 0.4 }}
                whileHover={{ y: -3 }}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.1] bg-[#0B0B10]/68 p-6 backdrop-blur-xl transition-colors hover:border-white/25"
              >
                <div className="flex items-center justify-between">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-zinc-100">
                    <Icon className="h-4 w-4 text-indigo-300" />
                  </div>
                  <div className="flex items-center gap-3">
                    {extra}
                    <span className="rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-indigo-200">
                      {label}
                    </span>
                  </div>
                </div>
                <div className="mt-6">
                  <h3 className="font-display text-base font-semibold tracking-tight text-white">
                    {title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                    {desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        {/* PUBLIC-DOMAIN CLASSICS */}
        <section id="classics" className="py-12 sm:py-16 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
            className="mb-8 max-w-2xl sm:mb-10"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-400">
              Included library
            </p>
            <h2 className="font-display mt-2 text-[clamp(1.6rem,3vw,2.5rem)] font-semibold tracking-tight text-white">
              Start with five timeless classics
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
              Curated public-domain books ready for section-by-section reading,
              audio narration across all 11 Sarvam AI languages, and
              voice-enabled active recall via Saaras V4.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PUBLIC_BOOKS.map((book, i) => (
              <motion.article
                key={book.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: i * 0.06, duration: 0.4 }}
                whileHover={{ y: -4 }}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0B0B10]/72 backdrop-blur-xl transition-colors hover:border-indigo-400/40"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-900">
                  <img
                    src={book.cover}
                    alt={`${book.title} by ${book.author} book cover`}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0B0B10] via-transparent to-transparent opacity-70"
                  />
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-display text-sm font-semibold tracking-tight text-white">
                    {book.title}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-medium text-indigo-300/90">
                    {book.author}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    {book.summary}
                  </p>
                </div>
              </motion.article>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-12 sm:py-16 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45 }}
            className="mb-8 max-w-xl sm:mb-10"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-indigo-400">
              FAQ
            </p>
            <h2 className="font-display mt-2 text-[clamp(1.6rem,3vw,2.5rem)] font-semibold tracking-tight text-white">
              Common questions
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {SITE_FAQS.map((faq) => (
              <details
                key={faq.question}
                className="group rounded-2xl border border-white/[0.1] bg-[#0B0B10]/70 px-6 py-4 backdrop-blur-xl transition-colors open:border-indigo-400/40"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-white">
                  <span>{faq.question}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 group-open:rotate-180 group-open:text-indigo-300" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* FINAL MINIMAL CTA */}
        <section className="py-12 sm:py-16 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.5 }}
            className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-white/[0.07] via-[#0B0B10]/85 to-indigo-950/55 px-6 py-10 text-center backdrop-blur-2xl sm:px-14 sm:py-14"
          >
            <h2 className="font-display mx-auto max-w-xl text-[clamp(1.75rem,3.4vw,2.75rem)] font-semibold tracking-tight text-white">
              Begin your next chapter anonymously.
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-zinc-400">
              Choose a handle, open a book, and see how much you truly remember.
            </p>
            <div className="mt-8 flex justify-center">
              <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
                <Link
                  href="/login?mode=register"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-7 py-3.5 text-sm font-semibold text-zinc-950 shadow-lg transition hover:bg-zinc-200"
                >
                  Create your handle
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </motion.div>
            </div>
          </motion.div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.08] bg-[#070709]/60 py-7 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col items-center justify-between gap-3 px-4 text-xs text-zinc-500 sm:flex-row sm:px-8 md:px-10 lg:px-12 xl:px-16">
          <span>ShelfMind (SoloShip) · Read · Recall · Rise</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a href="#classics" className="transition hover:text-zinc-200">
              Classics
            </a>
            <a href="#faq" className="transition hover:text-zinc-200">
              FAQ
            </a>
            <a href="/llms.txt" className="transition hover:text-zinc-200">
              llms.txt
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-zinc-200"
            >
              GitHub
            </a>
            <span>Sarvam Year-End Hackathon · Resolution 01</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
