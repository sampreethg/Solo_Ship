"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, BookOpen, Loader2, X } from "lucide-react";
import { WordDefineResult } from "@/lib/api";

interface WordMeaningPopoverProps {
  open: boolean;
  word: string;
  loading: boolean;
  error: string;
  result: WordDefineResult | null;
  darkMode: boolean;
  onClose: () => void;
}

export function WordMeaningPopover({
  open,
  word,
  loading,
  error,
  result,
  darkMode,
  onClose,
}: WordMeaningPopoverProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  const cardClass = darkMode
    ? "border-zinc-700/90 bg-[#14141A] text-zinc-100"
    : "border-zinc-200 bg-white text-zinc-900";
  const muted = darkMode ? "text-zinc-400" : "text-zinc-500";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="word-meaning-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/35 p-3 backdrop-blur-[2px] sm:items-center sm:p-5"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Meaning of ${word}`}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl ${cardClass}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display truncate text-base font-semibold tracking-tight">
                    {result?.word || word}
                  </h3>
                  {result?.part_of_speech && (
                    <span className={`text-[11px] font-medium ${muted}`}>
                      {result.part_of_speech}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close meaning"
                className={`rounded-lg p-1.5 transition ${
                  darkMode ? "hover:bg-zinc-800 text-zinc-400" : "hover:bg-zinc-100 text-zinc-500"
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              {loading && (
                <div className={`flex items-center gap-2 py-2 text-xs ${muted}`}>
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-500" aria-hidden="true" />
                  <span>Looking up meaning…</span>
                </div>
              )}

              {!loading && error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    <strong>Error:</strong> {error}
                  </span>
                </div>
              )}

              {!loading && !error && result && (
                <>
                  <p className="leading-relaxed">{result.meaning}</p>

                  {result.translated_meaning && (
                    <div
                      className={`rounded-xl border p-3 text-xs leading-relaxed ${
                        darkMode
                          ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-200"
                          : "border-indigo-200 bg-indigo-50/80 text-indigo-900"
                      }`}
                    >
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide opacity-75">
                        In your language
                      </span>
                      {result.translated_meaning}
                    </div>
                  )}

                  {result.example && (
                    <p className={`border-l-2 border-zinc-300 pl-3 text-xs italic dark:border-zinc-700 ${muted}`}>
                      “{result.example}”
                    </p>
                  )}

                  {result.synonyms.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className={`text-[10px] font-medium ${muted}`}>Similar:</span>
                      {result.synonyms.map((syn) => (
                        <span
                          key={syn}
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            darkMode
                              ? "border-zinc-700 bg-zinc-900 text-zinc-300"
                              : "border-zinc-200 bg-zinc-50 text-zinc-700"
                          }`}
                        >
                          {syn}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
