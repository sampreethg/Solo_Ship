"use client";

import React, { useState } from "react";
import { RecallSession, RecallSubmitResponse } from "@/lib/api";

interface Props {
  session: RecallSession | null;
  result: RecallSubmitResponse | null;
  generating: boolean;
  submitting: boolean;
  canGenerate: boolean;
  onGenerate: () => void;
  onSubmit: (answers: { question_id: string; answer: string }[]) => void;
}

export function RecallQuizCard({
  session,
  result,
  generating,
  submitting,
  canGenerate,
  onGenerate,
  onSubmit,
}: Props) {
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const payload = session.questions.map((q) => ({
      question_id: q.question_id,
      answer: (answers[q.question_id] || "").trim(),
    }));
    onSubmit(payload);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E9E9E7] pb-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#787774]">
            Active Recall • Sarvam 105B + Prism
          </p>
          <h2 className="text-lg font-semibold tracking-tight text-[#191919]">
            Recall Check
          </h2>
        </div>
        <button
          onClick={onGenerate}
          disabled={!canGenerate || generating}
          className="rounded-md bg-[#191919] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#2f2f2f] disabled:opacity-40"
        >
          {generating ? "Generating..." : session ? "New Question Set" : "Start Recall Check"}
        </button>
      </div>

      {!session && (
        <div className="rounded-lg border border-[#E9E9E7] bg-[#FBFBFA] p-5 text-sm text-[#787774]">
          Choose a username in the sidebar, select a book section, and start a recall check to log verified accuracy.
        </div>
      )}

      {session && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {session.questions.map((q, idx) => {
            const grade = result?.grades.find((g) => g.question_id === q.question_id);
            return (
              <div
                key={q.question_id}
                className="rounded-lg border border-[#E9E9E7] bg-white p-4"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tabular-nums text-[#787774]">
                    Question {idx + 1}
                  </span>
                  <span className="rounded border border-[#E9E9E7] bg-[#F7F6F3] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#787774]">
                    {q.difficulty}
                  </span>
                </div>

                <p className="mb-3 text-[15px] leading-relaxed text-[#191919]">
                  {q.prompt}
                </p>

                <textarea
                  rows={2}
                  value={answers[q.question_id] || ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                  }
                  placeholder="Write your recall in your own words..."
                  className="w-full rounded-md border border-[#E9E9E7] bg-[#FBFBFA] px-3 py-2 text-sm text-[#191919] placeholder-[#A5A4A0] outline-none focus:border-[#191919] focus:bg-white"
                />

                {grade && (
                  <div className="mt-3 space-y-2 border-t border-[#E9E9E7] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold tabular-nums text-[#191919]">
                        Score: {Math.round(grade.score * 100)}%
                      </span>
                      <span className="tabular-nums text-[#787774]">
                        Prism confidence: {Math.round(grade.prism_confidence * 100)}%
                      </span>
                    </div>

                    {/* Toggle block: Recall explanation */}
                    <details open className="group rounded-md border border-[#E9E9E7] bg-[#F7F6F3] px-3 py-2 text-xs">
                      <summary className="cursor-pointer select-none font-medium text-[#191919] list-none flex items-center gap-1.5">
                        <span className="inline-block text-[10px] text-[#787774] transition-transform group-open:rotate-90">
                          ▸
                        </span>
                        Recall explanation
                      </summary>
                      <p className="mt-1.5 leading-relaxed text-[#4A4945]">
                        {grade.feedback}
                      </p>
                    </details>

                    {/* Toggle block: Source citation */}
                    <details className="group rounded-md border border-[#E9E9E7] bg-[#FBFBFA] px-3 py-2 text-xs">
                      <summary className="cursor-pointer select-none font-medium text-[#191919] list-none flex items-center gap-1.5">
                        <span className="inline-block text-[10px] text-[#787774] transition-transform group-open:rotate-90">
                          ▸
                        </span>
                        Source citation
                      </summary>
                      <p className="mt-1.5 text-[#4A4945]">{grade.citation}</p>
                      {q.reference_excerpt && (
                        <blockquote className="mt-2 border-l-2 border-[#E9E9E7] pl-2.5 italic text-[#787774]">
                          “{q.reference_excerpt}”
                        </blockquote>
                      )}
                    </details>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-[#191919] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#2f2f2f] disabled:opacity-50"
          >
            {submitting ? "Grading with citations..." : "Submit Recall Answers"}
          </button>
        </form>
      )}

      {result && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E9E9E7] bg-[#F7F6F3] px-4 py-3 text-sm">
          <span className="font-medium text-[#191919]">
            Session Accuracy:{" "}
            <strong className="tabular-nums">{result.session_accuracy}%</strong>{" "}
            <span className="ml-1 rounded border border-[#E9E9E7] bg-white px-2 py-0.5 text-[11px] font-medium text-[#787774]">
              {result.verified ? "Verified" : "Needs review"}
            </span>
          </span>
          <span className="text-xs tabular-nums text-[#787774]">
            Book Score: <strong className="text-[#191919]">{result.book_score}</strong>
          </span>
        </div>
      )}
    </section>
  );
}
