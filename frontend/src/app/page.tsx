"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Maximize2,
  Minimize2,
  Moon,
  Sun,
  XCircle,
} from "lucide-react";
import { api, LeaderboardResponse, NarrateResponse, RecallSession, RecallSubmitResponse, SARVAM_LANGUAGES } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import { LeaderboardPanel } from "@/components/LeaderboardPanel";
import { ProgressBar } from "@/components/ProgressBar";
import { PublicHome } from "@/components/PublicHome";
import { AudioWave, ConfettiBurst, CountUp, FloatingParticles } from "@/components/MotionPrimitives";
import { MicRecallButton } from "@/components/MicRecallButton";
import { BookPageCurl } from "@/components/BookPageCurl";

type WorkspaceTab = "Read" | "Active Recall" | "Audio Narration" | "Insights";
const WORKSPACE_TABS: WorkspaceTab[] = ["Read", "Active Recall", "Audio Narration", "Insights"];
const SPARKLINE_BARS = [35, 55, 42, 70, 62, 85, 92];

export default function HomePage() {
  const {
    profile,
    isAuthenticated,
    authChecked,
    books,
    selectedBookId,
    setSelectedBookId,
    language,
    setLanguage,
    audioSpeed,
    autoPlayAudio,
    fontScale,
    setFontScale,
    darkMode,
    setDarkMode,
    refreshProfile,
    refreshProgress,
    markSectionViewed,
    markNarrationUsed,
  } = useApp();

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("Read");
  const [selectedSectionIdx, setSelectedSectionIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);

  // Lock background scroll & support Escape key when fullscreen reader is open
  useEffect(() => {
    if (!expanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  const [lbTab, setLbTab] = useState<"book" | "overall">("overall");
  const [bookBoard, setBookBoard] = useState<LeaderboardResponse | null>(null);
  const [overallBoard, setOverallBoard] = useState<LeaderboardResponse | null>(null);

  const [narration, setNarration] = useState<NarrateResponse | null>(null);
  const [narrateError, setNarrateError] = useState("");
  const [sectionText, setSectionText] = useState<string>("");
  const [loadingSection, setLoadingSection] = useState(false);
  const [loadingNarrate, setLoadingNarrate] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [showConfetti, setShowConfetti] = useState(false);
  const [recallSession, setRecallSession] = useState<RecallSession | null>(null);
  const [recallResult, setRecallResult] = useState<RecallSubmitResponse | null>(null);
  const [recallError, setRecallError] = useState("");
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loadingRecall, setLoadingRecall] = useState(false);
  const [loadingSubmit, setLoadingSubmit] = useState(false);

  const selectedBook = books.find((b) => b.book_id === selectedBookId) || books[0];
  const sections = selectedBook?.sections || [];
  const currentSection = sections[selectedSectionIdx] || sections[0];
  const pageTotal = selectedBook?.page_count || 12;
  const pageStart = currentSection?.page_start ?? 1;
  const pageEnd = currentSection?.page_end ?? pageStart;
  const isFirstSection = selectedSectionIdx <= 0;
  const isFinalSection = sections.length > 0 && selectedSectionIdx >= sections.length - 1;
  const sectionProgressPct =
    sections.length > 0
      ? Math.round(((selectedSectionIdx + 1) / sections.length) * 100)
      : 0;

  const cardBg = darkMode
    ? "bg-[#111115] border-zinc-800/80 text-zinc-100"
    : "bg-white border-zinc-200/80 text-zinc-900";
  const mutedText = darkMode ? "text-zinc-400" : "text-zinc-500";

  // Reset section-level state when switching books and fetch leaderboards ONLY when authenticated
  useEffect(() => {
    setSelectedSectionIdx(0);
    setNarration(null);
    setNarrateError("");
    setRecallSession(null);
    setRecallResult(null);
    setRecallError("");

    if (!isAuthenticated) return;

    (async () => {
      try {
        const [overall, perBook] = await Promise.all([
          api.getOverallLeaderboard(),
          selectedBook ? api.getBookLeaderboard(selectedBook.book_id) : Promise.resolve(null),
        ]);
        setOverallBoard(overall);
        if (perBook) setBookBoard(perBook);
      } catch {
        // Offline or transient failure
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBookId, isAuthenticated]);

  // Clear narration whenever section, book, or language changes
  useEffect(() => {
    setNarration(null);
    setNarrateError("");
    setAudioPlaying(false);
  }, [selectedSectionIdx, selectedBookId, language]);

  // Apply playbackRate and autoplay whenever audioSpeed or narration changes
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = audioSpeed;
    if (autoPlayAudio && narration && (narration.audio_url || narration.audio_base64)) {
      el.play().catch(() => {});
    }
  }, [audioSpeed, autoPlayAudio, narration]);

  // Load current section text when authenticated (section progress is marked on active navigation/actions)
  useEffect(() => {
    if (!isAuthenticated || !selectedBook || !currentSection) {
      setSectionText("");
      return;
    }
    if (currentSection.text) {
      setSectionText(currentSection.text);
      return;
    }
    let cancelled = false;
    setLoadingSection(true);
    api
      .getBookSection(selectedBook.book_id, currentSection.section_id)
      .then((sec) => {
        if (!cancelled) setSectionText(sec.text || "");
      })
      .catch(() => {
        if (!cancelled) setSectionText("");
      })
      .finally(() => {
        if (!cancelled) setLoadingSection(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, selectedBook?.book_id, currentSection?.section_id]);

  const handleNarrate = async () => {
    if (!selectedBook || !currentSection) return;
    setLoadingNarrate(true);
    setNarrateError("");
    try {
      const res = await api.narrate({
        book_id: selectedBook.book_id,
        section_id: currentSection.section_id,
        target_language: language,
      });
      setNarration(res);
      markSectionViewed(selectedBook.book_id, currentSection.section_id);
      markNarrationUsed(language);
    } catch (err) {
      setNarrateError(
        err instanceof Error ? err.message : "Could not generate narration for this section."
      );
    } finally {
      setLoadingNarrate(false);
    }
  };

  const handleGenerateRecall = async () => {
    if (!selectedBook || !currentSection) return;
    setLoadingRecall(true);
    setRecallResult(null);
    setRecallError("");
    setExpandedCitations({});
    try {
      const s = await api.generateRecall({
        book_id: selectedBook.book_id,
        section_id: currentSection.section_id,
        target_language: language,
        num_questions: 3,
      });
      setRecallSession(s);
      setAnswers({});
    } catch (err) {
      setRecallError(
        err instanceof Error ? err.message : "Could not generate recall questions."
      );
    } finally {
      setLoadingRecall(false);
    }
  };

  const handleSubmitRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recallSession || !selectedBook) return;
    setRecallError("");

    const unanswered = recallSession.questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => !(answers[q.question_id] || "").trim());

    if (unanswered.length > 0) {
      const nums = unanswered.map((u) => `Q${u.idx + 1}`).join(", ");
      setRecallError(`Please answer all questions before submitting (${nums} missing).`);
      return;
    }

    setLoadingSubmit(true);
    try {
      const res = await api.submitRecall({
        session_id: recallSession.session_id,
        answers: recallSession.questions.map((q) => ({
          question_id: q.question_id,
          answer: (answers[q.question_id] || "").trim(),
        })),
      });
      setRecallResult(res);
      refreshProfile(res.updated_profile);
      await refreshProgress();
      if (res.session_accuracy >= 60) {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 1600);
      }
      const [overall, perBook] = await Promise.all([
        api.getOverallLeaderboard(),
        api.getBookLeaderboard(selectedBook.book_id),
      ]);
      setOverallBoard(overall);
      setBookBoard(perBook);
    } catch (err) {
      setRecallError(
        err instanceof Error ? err.message : "Could not submit recall answers."
      );
    } finally {
      setLoadingSubmit(false);
    }
  };

  if (!authChecked || !isAuthenticated) {
    return <PublicHome />;
  }

  // Dynamic achievement banner based on actual profile stats
  let achievementBadge = "Getting Started";
  let achievementHeadline = "Read a section & test recall";
  let achievementSub = "Complete your first recall check to enter the rankings";
  if (profile.verified_sessions >= 5 && profile.recall_accuracy >= 80) {
    achievementBadge = "Verified Scholar";
    achievementHeadline = `${profile.recall_accuracy}% Verified Recall!`;
    achievementSub = `${profile.verified_sessions} verified checks across ${profile.books_read} book(s)`;
  } else if (profile.verified_sessions >= 1) {
    achievementBadge = "Active Challenger";
    achievementHeadline = `${profile.verified_sessions} Recall Check${profile.verified_sessions === 1 ? "" : "s"} Logged`;
    achievementSub = `Current recall average: ${profile.recall_accuracy}% · ${profile.streak_days}d streak`;
  } else if (profile.books_read > 0) {
    achievementBadge = "Reader In Progress";
    achievementHeadline = `${profile.books_read} Book${profile.books_read === 1 ? "" : "s"} Active`;
    achievementSub = "Run a recall check to lock in verified points";
  }

  return (
    <AppShell>
      <ConfettiBurst trigger={showConfetti} />

      {/* Fullscreen Zoom Reader (Laptop & Phone) */}
      <AnimatePresence>
        {expanded && selectedBook && (
          <motion.div
            key="fullscreen-reader"
            role="dialog"
            aria-modal="true"
            aria-label={`Fullscreen reader: ${selectedBook.title}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed inset-0 z-50 flex h-[100svh] w-screen flex-col p-3 sm:p-5 ${
              darkMode ? "bg-[#09090B] text-zinc-100" : "bg-[#FAFAFB] text-zinc-900"
            }`}
          >
            {/* Top Toolbar */}
            <div
              className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 sm:px-5 ${
                darkMode ? "border-zinc-800 bg-[#111115]" : "border-zinc-200 bg-white"
              }`}
            >
              <div className="min-w-0">
                <h2 className="font-display truncate text-sm font-semibold sm:text-base">
                  {selectedBook.title}
                </h2>
                <p className={`truncate text-[11px] ${mutedText}`}>
                  by {selectedBook.author} — Section {selectedSectionIdx + 1} of {sections.length}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <select
                  aria-label="Jump to section"
                  value={selectedSectionIdx}
                  onChange={(e) => {
                    const nextIdx = Number(e.target.value);
                    setSelectedSectionIdx(nextIdx);
                    const nextSec = sections[nextIdx];
                    if (selectedBook && nextSec) {
                      markSectionViewed(selectedBook.book_id, nextSec.section_id);
                    }
                  }}
                  className={`max-w-[140px] rounded-lg border px-2 py-1 text-xs font-medium outline-none sm:max-w-[200px] ${
                    darkMode ? "border-zinc-700 bg-zinc-900 text-zinc-100" : "border-zinc-200 bg-zinc-50 text-zinc-800"
                  }`}
                >
                  {sections.map((s, idx) => (
                    <option key={s.section_id} value={idx}>
                      {s.title}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-0.5 rounded-lg border border-zinc-200/80 p-0.5 dark:border-zinc-700">
                  <button type="button" onClick={() => setFontScale(Math.max(12, fontScale - 1))} aria-label="Decrease font size" className="rounded px-1.5 py-0.5 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800">A-</button>
                  <button type="button" onClick={() => setFontScale(Math.min(22, fontScale + 1))} aria-label="Increase font size" className="rounded px-1.5 py-0.5 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800">A+</button>
                  <button type="button" onClick={() => setDarkMode(!darkMode)} aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"} className="inline-flex items-center justify-center rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                    {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-zinc-600" />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    darkMode
                      ? "border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                      : "border-zinc-200 bg-zinc-100 text-zinc-900 hover:bg-zinc-200"
                  }`}
                >
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exit</span>
                </button>
              </div>
            </div>

            {/* Fullscreen Page Curl Body */}
            <div className="mx-auto flex w-full max-w-6xl flex-1 min-h-0 flex-col">
              <BookPageCurl
                bookId={selectedBook.book_id}
                bookTitle={selectedBook.title}
                sections={sections}
                activeIndex={selectedSectionIdx}
                onPageChange={(nextIdx) => {
                  setSelectedSectionIdx(nextIdx);
                  const nextSec = sections[nextIdx];
                  if (selectedBook && nextSec) {
                    markSectionViewed(selectedBook.book_id, nextSec.section_id);
                  }
                }}
                fontScale={Math.max(15, fontScale)}
                darkMode={darkMode}
                expanded
                fullscreen
                username={profile.username}
                targetLanguage={language}
              />
            </div>

            {/* Bottom Controls */}
            <div
              className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 ${
                darkMode ? "border-zinc-800 bg-[#111115]" : "border-zinc-200 bg-white"
              }`}
            >
              <div className="min-w-[140px] flex-1">
                <div className={`mb-1 flex justify-between text-[11px] font-medium tabular-nums ${mutedText}`}>
                  <span>pp. {pageStart}–{pageEnd} of {pageTotal}</span>
                  <span>{sectionProgressPct}%</span>
                </div>
                <ProgressBar value={sectionProgressPct} darkMode={darkMode} />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isFirstSection}
                  onClick={() => setSelectedSectionIdx((i) => Math.max(0, i - 1))}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                    darkMode
                      ? "border-zinc-700 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  Previous
                </button>
                {isFinalSection ? (
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false);
                      setWorkspaceTab("Active Recall");
                      if (!recallSession) handleGenerateRecall();
                    }}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                  >
                    Test Recall
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedBook && currentSection) {
                        markSectionViewed(selectedBook.book_id, currentSection.section_id);
                      }
                      const nextIdx = Math.min(sections.length - 1, selectedSectionIdx + 1);
                      setSelectedSectionIdx(nextIdx);
                      const nextSec = sections[nextIdx];
                      if (selectedBook && nextSec) {
                        markSectionViewed(selectedBook.book_id, nextSec.section_id);
                      }
                    }}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                  >
                    Next Section
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="space-y-4">
        {/* Main 2-Column Grid (~65% left / ~35% right) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[65%_minmax(0,1fr)]">
          {/* Left Column */}
          <div className="space-y-4">
            {/* Hero Banner */}
            <div className="layer-group shadow-accent relative overflow-hidden rounded-2xl border border-white/10 bg-[#0B0B10] bg-[radial-gradient(ellipse_80%_90%_at_85%_15%,rgba(99,102,241,0.42),transparent_60%),radial-gradient(ellipse_60%_70%_at_10%_90%,rgba(49,46,129,0.38),transparent_60%)] p-6 text-white">
              <FloatingParticles />
              <svg
                className="pointer-events-none absolute -bottom-2 right-2 h-36 w-48 opacity-25 sm:opacity-35"
                viewBox="0 0 200 140"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M20 140V80h20V60l10-20 10 20v20h20V40l15-25 15 25v40h20V60l10-20 10 20v20h20v60H20zm70-55a10 10 0 0 1 20 0v55H90V85z" />
              </svg>
              <div className="relative z-10 max-w-md space-y-3">
                <h1 className="font-display text-2xl font-bold leading-tight tracking-tight sm:text-[26px]">
                  Turn Reading into a Competitive Journey
                </h1>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setWorkspaceTab("Read");
                      setExpanded(true);
                      if (selectedBook && currentSection) {
                        markSectionViewed(selectedBook.book_id, currentSection.section_id);
                      }
                    }}
                    className="inline-flex items-center rounded-xl bg-indigo-500 px-5 py-2.5 text-xs font-semibold text-white shadow-[0_6px_18px_-4px_rgba(99,102,241,0.55)] transition hover:bg-indigo-400"
                  >
                    <span>Start Reading</span>
                  </button>
                  <span className="font-serif text-lg italic tracking-wide text-white/90">
                    ShelfMind
                  </span>
                </div>
              </div>
            </div>

            {/* Reader Card */}
            <div className={`rounded-2xl border p-5 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-800">
                <div className="flex flex-wrap gap-1.5">
                  {WORKSPACE_TABS.map((t) => {
                    const active = workspaceTab === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setWorkspaceTab(t)}
                        className={`relative z-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? "text-white"
                            : darkMode
                            ? "text-slate-400 hover:text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="workspace-tab-pill"
                            transition={{ type: "spring", stiffness: 380, damping: 30 }}
                            className="absolute inset-0 -z-10 rounded-lg bg-zinc-900 shadow-sm dark:bg-indigo-600"
                          />
                        )}
                        {t}
                      </button>
                    );
                  })}
                </div>
                <select
                  value={selectedBookId}
                  onChange={(e) => setSelectedBookId(e.target.value)}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-medium outline-none ${
                    darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-200 bg-[#F6F7FC]"
                  }`}
                >
                  {books.map((b) => (
                    <option key={b.book_id} value={b.book_id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </div>

              {workspaceTab === "Read" && selectedBook && (
                <div className="space-y-4">
                  <div className="flex flex-col gap-4 sm:flex-row">
                    <div className="flex w-32 shrink-0 flex-col items-center gap-2">
                      <div className={`relative flex h-40 w-32 flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br p-3 text-white shadow-md ${selectedBook.coverGradient}`}>
                        {["meditations", "the-art-of-war", "the-prince", "siddhartha", "as-a-man-thinketh"].includes(selectedBook.book_id) ? (
                          <>
                            <img
                              src={`/covers/${selectedBook.book_id}.png`}
                              alt={`${selectedBook.title} cover`}
                              decoding="async"
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
                          </>
                        ) : (
                          <span className="relative z-10 text-[9px] font-bold uppercase tracking-widest text-white/90">
                            Classic
                          </span>
                        )}
                        <div className="relative z-10 text-xs font-extrabold leading-snug drop-shadow">
                          {selectedBook.title}
                        </div>
                      </div>
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        Public Domain
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={selectedSectionIdx}
                          onChange={(e) => {
                            const nextIdx = Number(e.target.value);
                            setSelectedSectionIdx(nextIdx);
                            const nextSec = sections[nextIdx];
                            if (selectedBook && nextSec) {
                              markSectionViewed(selectedBook.book_id, nextSec.section_id);
                            }
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                            darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-200 bg-[#F6F7FC]"
                          }`}
                        >
                          {sections.map((s, idx) => (
                            <option key={s.section_id} value={idx}>
                              {s.title}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-1 rounded-lg border border-zinc-200/80 p-0.5 dark:border-zinc-700">
                          <button type="button" onClick={() => setFontScale(Math.max(12, fontScale - 1))} aria-label="Decrease font size" className="rounded px-1.5 py-0.5 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800">A-</button>
                          <button type="button" onClick={() => setFontScale(Math.min(20, fontScale + 1))} aria-label="Increase font size" className="rounded px-1.5 py-0.5 text-[11px] font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800">A+</button>
                          <button type="button" onClick={() => setDarkMode(!darkMode)} aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"} className="inline-flex items-center justify-center rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                            {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-zinc-600" />}
                          </button>
                          <button type="button" onClick={() => setExpanded(!expanded)} aria-label={expanded ? "Collapse reader" : "Expand reader"} className="inline-flex items-center justify-center rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <h2 className="text-lg font-extrabold tracking-tight">{selectedBook.title}</h2>
                        <p className={`text-[11px] ${mutedText}`}>
                          by {selectedBook.author} · Section {selectedSectionIdx + 1} of {sections.length} · pp. {pageStart}–{pageEnd} of {pageTotal}
                        </p>
                      </div>

                      <BookPageCurl
                        bookId={selectedBook.book_id}
                        bookTitle={selectedBook.title}
                        sections={sections}
                        activeIndex={selectedSectionIdx}
                        onPageChange={(nextIdx) => {
                          setSelectedSectionIdx(nextIdx);
                          const nextSec = sections[nextIdx];
                          if (selectedBook && nextSec) {
                            markSectionViewed(selectedBook.book_id, nextSec.section_id);
                          }
                        }}
                        fontScale={fontScale}
                        darkMode={darkMode}
                        expanded={expanded}
                        username={profile.username}
                        targetLanguage={language}
                      />

                      <div className="flex items-start gap-2 rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-100">
                        <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <p>
                          <span className="font-semibold">Quick Recall Tip:</span>{" "}
                          Pause after this passage and name the author’s core metaphor in your own words.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                    <div className="min-w-[180px] flex-1">
                      <div className={`mb-1 flex justify-between text-[11px] font-medium tabular-nums ${mutedText}`}>
                        <span>
                          Section {selectedSectionIdx + 1} of {sections.length} · pp. {pageStart}–{pageEnd} of {pageTotal}
                        </span>
                        <span>{sectionProgressPct}%</span>
                      </div>
                      <ProgressBar value={sectionProgressPct} darkMode={darkMode} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isFirstSection}
                        onClick={() => setSelectedSectionIdx((i) => Math.max(0, i - 1))}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                          darkMode
                            ? "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        ← Previous
                      </button>

                      {isFinalSection ? (
                        <button
                          type="button"
                          onClick={() => {
                            setWorkspaceTab("Active Recall");
                            if (!recallSession) handleGenerateRecall();
                          }}
                          className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                        >
                        Test Recall on This Section
                      </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (selectedBook && currentSection) {
                              markSectionViewed(selectedBook.book_id, currentSection.section_id);
                            }
                            const nextIdx = Math.min(sections.length - 1, selectedSectionIdx + 1);
                            setSelectedSectionIdx(nextIdx);
                            const nextSec = sections[nextIdx];
                            if (selectedBook && nextSec) {
                              markSectionViewed(selectedBook.book_id, nextSec.section_id);
                            }
                          }}
                          className="rounded-xl bg-[#352972] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#251C54]"
                        >
                        Next Section
                      </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {workspaceTab === "Active Recall" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={`text-xs ${mutedText}`}>
                      Quick check for {currentSection?.title}. For full sessions, visit{" "}
                      <Link href="/arena" className="font-semibold text-[#352972] underline dark:text-indigo-300">
                        Arena
                      </Link>.
                    </p>
                    <button
                      type="button"
                      onClick={handleGenerateRecall}
                      disabled={loadingRecall}
                      className="rounded-xl bg-[#352972] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {loadingRecall ? "Generating..." : recallSession ? "New Set" : "Start Recall"}
                    </button>
                  </div>

                  {recallError && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span><strong>Error:</strong> {recallError}</span>
                    </div>
                  )}

                  {recallSession && (
                    <form onSubmit={handleSubmitRecall} className="space-y-3">
                      {recallSession.questions.map((q, i) => {
                        const isEmpty = !(answers[q.question_id] || "").trim();
                        return (
                          <div key={q.question_id} className={`rounded-xl border p-3 ${darkMode ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-[#F9FAFD]"}`}>
                            <p className="mb-1.5 text-xs font-semibold">Q{i + 1}. {q.prompt}</p>
                            <textarea
                              rows={2}
                              value={answers[q.question_id] || ""}
                              onChange={(e) => {
                                setAnswers((p) => ({ ...p, [q.question_id]: e.target.value }));
                                if (recallError) setRecallError("");
                              }}
                              placeholder="Write in English, or speak in your own language..."
                              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${
                                recallError && isEmpty
                                  ? "border-rose-500"
                                  : darkMode
                                  ? "border-slate-700 bg-slate-900"
                                  : "border-slate-200 bg-white"
                              }`}
                            />
                            <div className="mt-2">
                              <MicRecallButton
                                darkMode={darkMode}
                                onResult={(res) => {
                                  const english = res.english_text || res.original_transcript;
                                  setAnswers((p) => ({
                                    ...p,
                                    [q.question_id]: p[q.question_id] ? `${p[q.question_id]} ${english}` : english,
                                  }));
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                      <button
                        type="submit"
                        disabled={loadingSubmit || Boolean(recallResult)}
                        className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        {loadingSubmit ? "Grading..." : recallResult ? "Submitted ✓" : "Submit Recall"}
                      </button>
                    </form>
                  )}

                  {recallResult && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold tabular-nums">
                        <span>
                          Accuracy: {recallResult.session_accuracy}% • Book Score: {recallResult.book_score}
                        </span>
                        <span className="rounded-full bg-emerald-600/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          {recallResult.verified ? "Verified Recall" : "Needs Review"}
                        </span>
                      </div>

                      {recallResult.grades.map((g, i) => {
                        const ok = g.score >= 0.6;
                        const qObj = recallSession?.questions.find((q) => q.question_id === g.question_id);
                        const isCitOpen = Boolean(expandedCitations[g.question_id]);
                        return (
                          <div
                            key={g.question_id}
                            className={`rounded-xl border p-3 text-xs ${
                              darkMode ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-[#F9FAFD]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-bold">
                                {ok ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                ) : (
                                  <XCircle className="h-4 w-4 text-rose-500" />
                                )}
                                Question {i + 1}
                              </span>
                              <span className="font-bold tabular-nums">{Math.round(g.score * 100)}%</span>
                            </div>
                            <p className="mt-1 leading-relaxed">{g.feedback}</p>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCitations((prev) => ({
                                  ...prev,
                                  [g.question_id]: !prev[g.question_id],
                                }))
                              }
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
                            >
                              {isCitOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              <span>{isCitOpen ? "Hide source citation" : "View source citation"}</span>
                            </button>
                            {isCitOpen && (
                              <div className={`mt-1.5 rounded-lg border p-2 text-[11px] ${darkMode ? "border-slate-800 bg-slate-900 text-slate-300" : "border-slate-200 bg-white text-slate-600"}`}>
                                <p className="font-semibold">Source: {g.citation}</p>
                                {qObj?.reference_excerpt && (
                                  <p className="mt-1 italic opacity-90">“{qObj.reference_excerpt}”</p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {workspaceTab === "Audio Narration" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <select
                        value={language}
                        onChange={(e) => setLanguage(e.target.value as typeof language)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-[#F6F7FC]"}`}
                      >
                        {SARVAM_LANGUAGES.map((langOpt) => (
                          <option key={langOpt.code} value={langOpt.code}>
                            {langOpt.label}
                          </option>
                        ))}
                      </select>
                      <span className={`text-[11px] tabular-nums ${mutedText}`}>
                        {audioSpeed.toFixed(1)}× speed
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleNarrate}
                      disabled={loadingNarrate}
                      className="rounded-xl bg-[#352972] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {loadingNarrate ? "Preparing..." : "Narrate Section"}
                    </button>
                  </div>

                  {narrateError && (
                    <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span><strong>Error:</strong> {narrateError}</span>
                    </div>
                  )}

                  {narration && (
                    <div className={`space-y-2 rounded-xl border p-3 text-xs ${darkMode ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-[#F9FAFD]"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-2 text-[11px] font-medium ${mutedText}`}>
                          <AudioWave active={audioPlaying} />
                          {audioPlaying ? "Playing Bulbul narration" : narration.mode === "mock" ? "Text preview ready" : "Ready to play"}
                        </span>
                        {narration.cached && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            Cached
                          </span>
                        )}
                      </div>
                      {(narration.audio_url || narration.audio_base64) && (
                        <audio
                          ref={audioRef}
                          controls
                          autoPlay={autoPlayAudio}
                          onLoadedMetadata={() => {
                            if (audioRef.current) audioRef.current.playbackRate = audioSpeed;
                          }}
                          onPlay={() => {
                            if (audioRef.current) audioRef.current.playbackRate = audioSpeed;
                            setAudioPlaying(true);
                          }}
                          onPause={() => setAudioPlaying(false)}
                          onEnded={() => setAudioPlaying(false)}
                          className="w-full"
                          src={narration.audio_url || `data:audio/wav;base64,${narration.audio_base64}`}
                        />
                      )}
                      {narration.message && (
                        <p className={`text-[11px] ${mutedText}`}>{narration.message}</p>
                      )}
                      <p className="leading-relaxed">{narration.translated_text}</p>
                    </div>
                  )}
                </div>
              )}

              {workspaceTab === "Insights" && (
                <div className="grid grid-cols-3 gap-3">
                  <div className={`rounded-xl border p-3 ${darkMode ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-[#F9FAFD]"}`}>
                    <p className={`text-[11px] ${mutedText}`}>Verified</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{profile.verified_sessions}</p>
                  </div>
                  <div className={`rounded-xl border p-3 ${darkMode ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-[#F9FAFD]"}`}>
                    <p className={`text-[11px] ${mutedText}`}>Book Progress</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{selectedBook?.progress ?? sectionProgressPct}%</p>
                  </div>
                  <div className={`rounded-xl border p-3 ${darkMode ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-[#F9FAFD]"}`}>
                    <p className={`text-[11px] ${mutedText}`}>Language</p>
                    <p className="mt-1 text-xl font-bold">{language}</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div>
            <LeaderboardPanel
              tab={lbTab}
              onTabChange={setLbTab}
              bookBoard={bookBoard}
              overallBoard={overallBoard}
              currentUsername={profile.username}
              darkMode={darkMode}
            />
          </div>
        </div>

        {/* Bottom Strip */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={`flex items-end justify-between rounded-2xl border p-4 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
            <div>
              <p className={`text-xs font-medium ${mutedText}`}>Books Read</p>
              <p className="mt-1.5 text-3xl font-extrabold tabular-nums">
                <CountUp value={profile.books_read} />
              </p>
              <p className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Active shelf</p>
            </div>
            <div className="flex h-12 items-end gap-1" aria-hidden="true">
              {SPARKLINE_BARS.map((h, i) => (
                <motion.span
                  key={i}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: i * 0.06, duration: 0.45, ease: "easeOut" }}
                  style={{ height: `${h}%`, transformOrigin: "bottom" }}
                  className={`w-2 rounded-t ${i === SPARKLINE_BARS.length - 1 ? "bg-zinc-900 dark:bg-indigo-400" : "bg-indigo-200 dark:bg-slate-700"}`}
                />
              ))}
            </div>
          </div>

          <div className={`flex items-center justify-between rounded-2xl border p-4 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
            <div>
              <p className={`text-xs font-medium ${mutedText}`}>Recall Accuracy</p>
              <p className="mt-1.5 text-3xl font-extrabold tabular-nums">
                <CountUp value={profile.recall_accuracy} suffix="%" />
              </p>
              <p className={`mt-1 text-[11px] ${mutedText}`}>Verified average</p>
            </div>
            <AccuracyRing value={profile.recall_accuracy} />
          </div>

          <div className={`rounded-2xl border p-4 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
            <p className={`text-xs font-medium ${mutedText}`}>Reading Streak</p>
            <p className="mt-1.5 text-3xl font-extrabold tabular-nums">
              <CountUp value={profile.streak_days} /> <span className="text-sm font-semibold">days</span>
            </p>
            <p className={`mt-1 text-[11px] tabular-nums ${mutedText}`}>
              Verified: <strong className="text-amber-600 dark:text-amber-400">{profile.verified_sessions}</strong>
            </p>
          </div>

          <Link
            href="/badges"
            className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#18181B] to-[#312E81] p-4 text-white shadow-sm transition hover:opacity-95"
          >
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                {achievementBadge}
              </span>
              <span className="text-lg" aria-hidden="true">🏆</span>
            </div>
            <div className="mt-2">
              <p className="text-base font-extrabold tracking-tight">{achievementHeadline}</p>
              <p className="text-[11px] text-indigo-100/85">{achievementSub}</p>
            </div>
          </Link>
        </section>
      </div>
    </AppShell>
  );
}

function AccuracyRing({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  const r = 24;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0">
      <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeWidth="6" className="text-[#EEF0F8] dark:text-slate-800" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="#5B47C2" strokeWidth="6" strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset} transform="rotate(-90 32 32)" />
      <text x="32" y="36" textAnchor="middle" className="fill-current text-[11px] font-bold tabular-nums">{Math.round(clamped)}%</text>
    </svg>
  );
}
