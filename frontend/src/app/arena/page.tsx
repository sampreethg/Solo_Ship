"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, XCircle, ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { api, RecallDifficulty, RecallSession, RecallSubmitResponse } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { ProgressBar } from "@/components/ProgressBar";
import { useApp } from "@/components/AppProvider";
import { ConfettiBurst, CountUp } from "@/components/MotionPrimitives";
import { MicRecallButton } from "@/components/MicRecallButton";

type Difficulty = "Easy" | "Medium" | "Hard";

export default function ArenaPage() {
  const { books, selectedBookId, language, darkMode, refreshProfile, refreshProgress } = useApp();
  const [bookId, setBookId] = useState(selectedBookId || books[0]?.book_id || "");
  const [chapterIdx, setChapterIdx] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>("Medium");

  const [session, setSession] = useState<RecallSession | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [voiceNotes, setVoiceNotes] = useState<Record<string, { orig: string; lang: string; model: string }>>({});
  const [result, setResult] = useState<RecallSubmitResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [missingQuestionIds, setMissingQuestionIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);

  // Sync bookId once books finish loading
  useEffect(() => {
    if (!bookId && books.length > 0) {
      setBookId(selectedBookId || books[0].book_id);
    }
  }, [bookId, books, selectedBookId]);

  const selectedBook = books.find((b) => b.book_id === bookId) || books[0];
  const chapters = selectedBook?.sections || [];
  const activeChapter = chapters[chapterIdx] || chapters[0];

  const cardBg = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/70 text-slate-900";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-500";

  const startSession = async () => {
    if (!selectedBook || !activeChapter) {
      setErrorMsg("Select a book and chapter first.");
      return;
    }
    setLoading(true);
    setResult(null);
    setErrorMsg("");
    setMissingQuestionIds({});
    setCurrentIdx(0);
    setAnswers({});
    setVoiceNotes({});
    try {
      const s = await api.generateRecall({
        book_id: selectedBook.book_id,
        section_id: activeChapter.section_id,
        target_language: language,
        num_questions: 3,
        difficulty: difficulty.toLowerCase() as RecallDifficulty,
      });
      setSession(s);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not generate recall challenge."
      );
    } finally {
      setLoading(false);
    }
  };

  const currentQuestion = session?.questions[currentIdx];
  const isFirst = currentIdx <= 0;
  const isLast = session ? currentIdx === session.questions.length - 1 : false;

  const handleFinish = async () => {
    if (!session || !selectedBook) return;
    setErrorMsg("");

    const missingMap: Record<string, boolean> = {};
    const missingNums: number[] = [];
    session.questions.forEach((q, idx) => {
      if (!(answers[q.question_id] || "").trim()) {
        missingMap[q.question_id] = true;
        missingNums.push(idx + 1);
      }
    });

    if (missingNums.length > 0) {
      setMissingQuestionIds(missingMap);
      const firstMissingIdx = session.questions.findIndex((q) => missingMap[q.question_id]);
      if (firstMissingIdx >= 0) setCurrentIdx(firstMissingIdx);
      setErrorMsg(
        `Please answer all questions before grading (missing Question ${missingNums.join(", ")}).`
      );
      return;
    }

    setLoading(true);
    try {
      const res = await api.submitRecall({
        session_id: session.session_id,
        answers: session.questions.map((q) => ({
          question_id: q.question_id,
          answer: (answers[q.question_id] || "").trim(),
        })),
      });
      setResult(res);
      refreshProfile(res.updated_profile);
      await refreshProgress();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to grade recall answers."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="Recall Arena"
          subtitle="Test your retention one question at a time with source-grounded grading."
          darkMode={darkMode}
        />

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300"
          >
            {errorMsg}
          </div>
        )}

        {/* Challenge Setup */}
        {!session && !result && (
          <div className="space-y-4">
            <div className={`rounded-2xl border p-6 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
              <h2 className="mb-4 text-sm font-bold">Configure Recall Challenge</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className={`mb-1 block text-xs font-medium ${mutedText}`}>Book</label>
                  <select
                    value={bookId}
                    onChange={(e) => {
                      setBookId(e.target.value);
                      setChapterIdx(0);
                    }}
                    className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${
                      darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-200 bg-[#F7F8FC]"
                    }`}
                  >
                    {books.map((b) => (
                      <option key={b.book_id} value={b.book_id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={`mb-1 block text-xs font-medium ${mutedText}`}>Chapter</label>
                  <select
                    value={chapterIdx}
                    onChange={(e) => setChapterIdx(Number(e.target.value))}
                    className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${
                      darkMode ? "border-slate-700 bg-slate-800 text-white" : "border-slate-200 bg-[#F7F8FC]"
                    }`}
                  >
                    {chapters.map((c, idx) => (
                      <option key={c.section_id} value={idx}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={`mb-1 block text-xs font-medium ${mutedText}`}>Difficulty</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(["Easy", "Medium", "Hard"] as Difficulty[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDifficulty(d)}
                        className={`rounded-lg border py-2 text-[11px] font-semibold transition ${
                          difficulty === d
                            ? "border-[#352972] bg-[#352972] text-white"
                            : darkMode
                            ? "border-slate-700 bg-slate-800 text-slate-300"
                            : "border-slate-200 bg-[#F7F8FC] text-slate-600"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={startSession}
                disabled={loading || books.length === 0}
                className="mt-5 w-full rounded-xl bg-[#352972] py-2.5 text-sm font-bold text-white transition hover:bg-[#251C54] disabled:opacity-50"
              >
                {loading ? "Preparing Challenge..." : "Start Recall"}
              </button>
            </div>
          </div>
        )}

        {/* Active Single-Question Session */}
        {session && currentQuestion && !result && (
          <div className={`rounded-2xl border p-6 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
            <div className="mb-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold tabular-nums">
                  Question {currentIdx + 1} of {session.questions.length}
                </span>
                <div className="flex items-center gap-1.5">
                  {session.questions.map((q, idx) => {
                    const answered = Boolean((answers[q.question_id] || "").trim());
                    const isCurrent = idx === currentIdx;
                    const isMissing = Boolean(missingQuestionIds[q.question_id]) && !answered;
                    return (
                      <button
                        key={q.question_id}
                        type="button"
                        onClick={() => setCurrentIdx(idx)}
                        className={`h-6 min-w-[24px] rounded-full px-2 text-[10px] font-bold transition ${
                          isCurrent
                            ? "bg-[#352972] text-white"
                            : isMissing
                            ? "bg-rose-500/20 text-rose-500 ring-1 ring-rose-500"
                            : answered
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : darkMode
                            ? "bg-slate-800 text-slate-400"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        Q{idx + 1}
                      </button>
                    );
                  })}
                  <span className="ml-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#352972] dark:text-indigo-300">
                    {currentQuestion.difficulty}
                  </span>
                </div>
              </div>
              <ProgressBar
                value={((currentIdx + 1) / session.questions.length) * 100}
                darkMode={darkMode}
              />
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={currentQuestion.question_id}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <h2 className="mb-4 text-lg font-bold leading-snug">
                  {currentQuestion.prompt}
                </h2>

                <textarea
                  rows={4}
                  value={answers[currentQuestion.question_id] || ""}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAnswers((prev) => ({
                      ...prev,
                      [currentQuestion.question_id]: val,
                    }));
                    if (val.trim()) {
                      setMissingQuestionIds((prev) => ({
                        ...prev,
                        [currentQuestion.question_id]: false,
                      }));
                    }
                    if (errorMsg) setErrorMsg("");
                  }}
                  placeholder="Write your recall in English, or tap Speak Answer to answer in your own language..."
                  className={`w-full rounded-xl border p-3.5 text-sm outline-none focus:border-indigo-500 ${
                    missingQuestionIds[currentQuestion.question_id] &&
                    !(answers[currentQuestion.question_id] || "").trim()
                      ? "border-rose-500"
                      : darkMode
                      ? "border-slate-700 bg-slate-950 text-white"
                      : "border-slate-200 bg-[#F9FAFD] text-slate-900"
                  }`}
                />
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <MicRecallButton
                    darkMode={darkMode}
                    onResult={(res) => {
                      const qid = currentQuestion.question_id;
                      const english = res.english_text || res.original_transcript;
                      setAnswers((prev) => ({
                        ...prev,
                        [qid]: prev[qid] ? `${prev[qid]} ${english}` : english,
                      }));
                      setVoiceNotes((prev) => ({
                        ...prev,
                        [qid]: {
                          orig: res.original_transcript,
                          lang: res.detected_language,
                          model: res.translation_model,
                        },
                      }));
                    }}
                  />
                  {voiceNotes[currentQuestion.question_id] && (
                    <span className={`text-[10px] ${mutedText}`}>
                      Heard ({voiceNotes[currentQuestion.question_id].lang}) → English via {voiceNotes[currentQuestion.question_id].model}
                    </span>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                  darkMode
                    ? "border-slate-700 bg-slate-800 text-slate-200"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-2">
                {!isLast && (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => i + 1)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#352972] px-5 py-2 text-xs font-bold text-white hover:bg-[#251C54]"
                  >
                    <span>Next Question</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}

                {isLast && (
                  <button
                    type="button"
                    onClick={handleFinish}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    <span>{loading ? "Grading..." : "Finish & Grade"}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Completion Summary */}
        {result && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            className="space-y-4"
          >
            <ConfettiBurst trigger={result.session_accuracy >= 60} />
            <div className={`rounded-2xl border p-6 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/70 pb-4 dark:border-slate-800">
                <div>
                  <p className={`text-xs font-medium ${mutedText}`}>Session Complete</p>
                  <h2 className="text-3xl font-extrabold tabular-nums">
                    <CountUp value={result.session_accuracy} suffix="%" /> Accuracy
                  </h2>
                </div>
                <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {result.verified ? "Verified Recall" : "Needs Review"}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {result.grades.map((g, i) => {
                  const ok = g.score >= 0.6;
                  return (
                    <div
                      key={g.question_id}
                      className={`rounded-xl border p-4 text-xs ${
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
                      <p className="mt-1.5">{g.feedback}</p>
                      <p className={`mt-1 text-[11px] ${mutedText}`}>Source: {g.citation}</p>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  setResult(null);
                  setErrorMsg("");
                }}
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#352972] px-5 py-2 text-xs font-bold text-white hover:bg-[#251C54]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Start Another Challenge</span>
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </AppShell>
  );
}
