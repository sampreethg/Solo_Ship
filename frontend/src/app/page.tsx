"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { api, LeaderboardResponse, NarrateResponse, RecallSession, RecallSubmitResponse } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { useApp } from "@/components/AppProvider";
import { LeaderboardPanel } from "@/components/LeaderboardPanel";
import { ProgressBar } from "@/components/ProgressBar";
import { PublicHome } from "@/components/PublicHome";
import { AudioWave, ConfettiBurst, CountUp, FloatingParticles } from "@/components/MotionPrimitives";
import { MicRecallButton } from "@/components/MicRecallButton";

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
    fontScale,
    setFontScale,
    darkMode,
    setDarkMode,
    refreshProfile,
  } = useApp();

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("Read");
  const [selectedSectionIdx, setSelectedSectionIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const [lbTab, setLbTab] = useState<"book" | "overall">("overall");
  const [bookBoard, setBookBoard] = useState<LeaderboardResponse | null>(null);
  const [overallBoard, setOverallBoard] = useState<LeaderboardResponse | null>(null);

  const [narration, setNarration] = useState<NarrateResponse | null>(null);
  const [sectionText, setSectionText] = useState<string>("");
  const [loadingSection, setLoadingSection] = useState(false);
  const [loadingNarrate, setLoadingNarrate] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [recallSession, setRecallSession] = useState<RecallSession | null>(null);
  const [recallResult, setRecallResult] = useState<RecallSubmitResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loadingRecall, setLoadingRecall] = useState(false);
  const [loadingSubmit, setLoadingSubmit] = useState(false);

  const selectedBook = books.find((b) => b.book_id === selectedBookId) || books[0];
  const sections = selectedBook?.sections || [];
  const currentSection = sections[selectedSectionIdx] || sections[0];
  const pageTotal = selectedBook?.page_count || 12;
  const currentPage = Math.min(pageTotal, selectedSectionIdx + 1);
  const progressPct = Math.round((currentPage / Math.max(1, pageTotal)) * 100);

  const cardBg = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/70 text-slate-900";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-500";

  useEffect(() => {
    setSelectedSectionIdx(0);
    setNarration(null);
    setRecallSession(null);
    setRecallResult(null);
    (async () => {
      try {
        const [overall, perBook] = await Promise.all([
          api.getOverallLeaderboard(),
          selectedBook ? api.getBookLeaderboard(selectedBook.book_id) : Promise.resolve(null),
        ]);
        setOverallBoard(overall);
        if (perBook) setBookBoard(perBook);
      } catch {
        // Offline fallback state
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBookId]);

  useEffect(() => {
    if (!selectedBook || !currentSection) {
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
  }, [selectedBook?.book_id, currentSection?.section_id]);

  const handleNarrate = async () => {
    if (!selectedBook || !currentSection) return;
    setLoadingNarrate(true);
    try {
      const res = await api.narrate({
        book_id: selectedBook.book_id,
        section_id: currentSection.section_id,
        target_language: language,
      });
      setNarration(res);
    } catch {
      setNarration({
        book_id: selectedBook.book_id,
        section_id: currentSection.section_id,
        target_language: language,
        translated_text: currentSection.text,
        cached: false,
        mode: "mock",
        message: "Offline preview — start FastAPI backend for Bulbul narration.",
      });
    } finally {
      setLoadingNarrate(false);
    }
  };

  const handleGenerateRecall = async () => {
    if (!selectedBook || !currentSection) return;
    setLoadingRecall(true);
    setRecallResult(null);
    try {
      const s = await api.generateRecall({
        username: profile.username,
        book_id: selectedBook.book_id,
        section_id: currentSection.section_id,
        target_language: language,
        num_questions: 3,
      });
      setRecallSession(s);
      setAnswers({});
    } catch {
      // Offline preview
    } finally {
      setLoadingRecall(false);
    }
  };

  const handleSubmitRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recallSession) return;
    setLoadingSubmit(true);
    try {
      const res = await api.submitRecall({
        session_id: recallSession.session_id,
        username: profile.username,
        answers: recallSession.questions.map((q) => ({
          question_id: q.question_id,
          answer: (answers[q.question_id] || "").trim(),
        })),
      });
      setRecallResult(res);
      refreshProfile(res.updated_profile);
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
    } finally {
      setLoadingSubmit(false);
    }
  };

  if (!authChecked || !isAuthenticated) {
    return <PublicHome />;
  }

  return (
    <AppShell>
      <ConfettiBurst trigger={showConfetti} />
      <div className="space-y-4">
        {/* Main 2-Column Grid (~65% left / ~35% right) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[65%_minmax(0,1fr)]">
          {/* Left Column */}
          <div className="space-y-4">
            {/* Hero Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#18181B] via-[#27272A] to-[#312E81] p-6 text-white shadow-sm">
              <FloatingParticles />
              <svg
                className="pointer-events-none absolute -bottom-2 right-2 h-36 w-48 opacity-30 sm:opacity-45"
                viewBox="0 0 200 140"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M20 140V80h20V60l10-20 10 20v20h20V40l15-25 15 25v40h20V60l10-20 10 20v20h20v60H20zm70-55a10 10 0 0 1 20 0v55H90V85z" />
              </svg>
              <div className="relative z-10 max-w-md space-y-3">
                <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-[26px]">
                  Turn Reading into a Competitive Journey
                </h1>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => setWorkspaceTab("Read")}
                    className="rounded-xl bg-[#352972] px-5 py-2.5 text-xs font-bold text-white shadow transition hover:bg-[#251C54]"
                  >
                    Start Reading →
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
                        {["meditations", "the-art-of-war", "the-prince", "siddhartha", "as-a-man-thinketh"].includes(selectedBook.book_id) && (
                          <>
                            <img
                              src={`/covers/${selectedBook.book_id}.png`}
                              alt={`${selectedBook.title} cover`}
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/35" />
                          </>
                        )}
                        <span className="relative z-10 text-[9px] font-bold uppercase tracking-widest text-white/90">
                          Classic
                        </span>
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
                          onChange={(e) => setSelectedSectionIdx(Number(e.target.value))}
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

                        <div className="flex items-center gap-1 rounded-lg border border-slate-200/80 p-0.5 dark:border-slate-700">
                          <button type="button" onClick={() => setFontScale(Math.max(12, fontScale - 1))} className="rounded px-1.5 py-0.5 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">A-</button>
                          <button type="button" onClick={() => setFontScale(Math.min(20, fontScale + 1))} className="rounded px-1.5 py-0.5 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">A+</button>
                          <button type="button" onClick={() => setDarkMode(!darkMode)} className="rounded px-1.5 py-0.5 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800">{darkMode ? "☀️" : "🌙"}</button>
                          <button type="button" onClick={() => setExpanded(!expanded)} className="rounded px-1.5 py-0.5 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800">{expanded ? "⤡" : "⤢"}</button>
                        </div>
                      </div>

                      <div>
                        <h2 className="text-lg font-extrabold tracking-tight">{selectedBook.title}</h2>
                        <p className={`text-[11px] ${mutedText}`}>by {selectedBook.author}</p>
                      </div>

                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`${selectedBook.book_id}-${currentSection?.section_id}`}
                          initial={{ opacity: 0, x: 10 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -10 }}
                          transition={{ duration: 0.22 }}
                          className="relative"
                        >
                          <p
                            className={`leading-relaxed ${expanded ? "min-h-[160px]" : ""} ${darkMode ? "text-slate-200" : "text-slate-700"}`}
                            style={{ fontSize: `${fontScale}px` }}
                          >
                            {loadingSection ? "Loading section…" : sectionText || currentSection?.text}
                          </p>
                          <div
                            aria-hidden="true"
                            className="pointer-events-none select-none absolute bottom-1 right-2 text-[10px] font-medium tracking-wider opacity-[0.18]"
                          >
                            ShelfMind · @{profile.username}
                          </div>
                        </motion.div>
                      </AnimatePresence>

                      <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-100">
                        <span className="font-bold">💡 Quick Recall Tip:</span>{" "}
                        Pause after this passage and name the author’s core metaphor in your own words.
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                    <div className="min-w-[180px] flex-1">
                      <div className={`mb-1 flex justify-between text-[11px] font-medium tabular-nums ${mutedText}`}>
                        <span>Page {currentPage} of {pageTotal}</span>
                        <span>{progressPct}%</span>
                      </div>
                      <ProgressBar value={progressPct} darkMode={darkMode} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedSectionIdx((i) => (sections.length ? (i + 1) % sections.length : 0))}
                      className="rounded-xl bg-[#352972] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#251C54]"
                    >
                      Next Page →
                    </button>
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
                  {recallSession && (
                    <form onSubmit={handleSubmitRecall} className="space-y-3">
                      {recallSession.questions.map((q, i) => (
                        <div key={q.question_id} className={`rounded-xl border p-3 ${darkMode ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-[#F9FAFD]"}`}>
                          <p className="mb-1.5 text-xs font-semibold">Q{i + 1}. {q.prompt}</p>
                          <textarea
                            rows={2}
                            value={answers[q.question_id] || ""}
                            onChange={(e) => setAnswers((p) => ({ ...p, [q.question_id]: e.target.value }))}
                            placeholder="Write in English, or speak in your own language..."
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${darkMode ? "border-slate-700 bg-slate-900" : "border-slate-200 bg-white"}`}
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
                      ))}
                      <button type="submit" disabled={loadingSubmit} className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white disabled:opacity-50">
                        {loadingSubmit ? "Grading..." : "Submit Recall"}
                      </button>
                    </form>
                  )}
                  {recallResult && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold tabular-nums">
                      Accuracy: {recallResult.session_accuracy}% • Book Score: {recallResult.book_score}
                    </div>
                  )}
                </div>
              )}

              {workspaceTab === "Audio Narration" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as typeof language)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs ${darkMode ? "border-slate-700 bg-slate-800" : "border-slate-200 bg-[#F6F7FC]"}`}
                    >
                      <option value="en-IN">English (en-IN)</option>
                      <option value="hi-IN">Hindi (hi-IN)</option>
                      <option value="ta-IN">Tamil (ta-IN)</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleNarrate}
                      disabled={loadingNarrate}
                      className="rounded-xl bg-[#352972] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {loadingNarrate ? "Preparing..." : "Narrate Section"}
                    </button>
                  </div>
                  {narration && (
                    <div className={`space-y-2 rounded-xl border p-3 text-xs ${darkMode ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-[#F9FAFD]"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-2 text-[11px] font-medium ${mutedText}`}>
                          <AudioWave active={audioPlaying} />
                          {audioPlaying ? "Playing Bulbul narration" : "Ready to play"}
                        </span>
                        {narration.cached && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                            Cached
                          </span>
                        )}
                      </div>
                      {(narration.audio_url || narration.audio_base64) && (
                        <audio
                          controls
                          onPlay={() => setAudioPlaying(true)}
                          onPause={() => setAudioPlaying(false)}
                          onEnded={() => setAudioPlaying(false)}
                          className="w-full"
                          src={narration.audio_url || `data:audio/wav;base64,${narration.audio_base64}`}
                        />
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
                    <p className={`text-[11px] ${mutedText}`}>Progress</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{progressPct}%</p>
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

          <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-[#18181B] to-[#312E81] p-4 text-white shadow-sm">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">Achievement</span>
              <span className="text-lg" aria-hidden="true">🏆</span>
            </div>
            <div className="mt-2">
              <p className="text-base font-extrabold tracking-tight">You’re in the Top 10%!</p>
              <p className="text-[11px] text-indigo-100/85">Keep your recall accuracy high</p>
            </div>
          </div>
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
