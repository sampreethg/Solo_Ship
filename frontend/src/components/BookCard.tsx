"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { LibraryBook } from "./AppProvider";
import { ProgressBar } from "./ProgressBar";

const BOOK_COVERS: Record<string, string> = {
  meditations: "/covers/meditations.png",
  "the-art-of-war": "/covers/the-art-of-war.png",
  "the-prince": "/covers/the-prince.png",
  siddhartha: "/covers/siddhartha.png",
  "as-a-man-thinketh": "/covers/as-a-man-thinketh.png",
};

export function BookCard({
  book,
  darkMode = false,
  onContinue,
}: {
  book: LibraryBook;
  darkMode?: boolean;
  onContinue: () => void;
}) {
  const coverSrc = BOOK_COVERS[book.book_id];
  const cardBg = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/70 text-slate-900";
  const statusStyle =
    book.status === "Completed"
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      : "bg-indigo-500/15 text-[#352972] dark:text-indigo-300";

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.18 }}
      className={`flex flex-col justify-between rounded-2xl border p-4 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}
    >
      <div>
        <div
          className={`relative flex h-44 w-full flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br p-4 text-white shadow-inner ${book.coverGradient}`}
        >
          {coverSrc && (
            <>
              <img
                src={coverSrc}
                alt={`${book.title} cover`}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/35"
              />
            </>
          )}
          <span className="relative z-10 self-start rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm">
            {book.page_count}p
          </span>
          <h3 className="relative z-10 text-base font-extrabold leading-snug drop-shadow">
            {book.title}
          </h3>
        </div>

        <div className="mt-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="truncate text-sm font-bold">{book.title}</h4>
            <p className={`truncate text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
              {book.author}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusStyle}`}>
            {book.status}
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <div className={`mb-1 flex justify-between text-[11px] tabular-nums ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
            <span>Progress</span>
            <span>{book.progress}%</span>
          </div>
          <ProgressBar value={book.progress} darkMode={darkMode} />
        </div>

        <button
          type="button"
          onClick={onContinue}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#352972] py-2 text-xs font-semibold text-white transition hover:bg-[#251C54]"
        >
          <span>{book.status === "Completed" ? "Review Book" : "Continue Reading"}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
