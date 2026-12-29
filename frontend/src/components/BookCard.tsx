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
    ? "bg-[#111115] border-zinc-800/80 text-zinc-100 hover:border-zinc-700"
    : "bg-white border-zinc-200/80 text-zinc-900 hover:border-zinc-300";
  const statusStyle =
    book.status === "Completed"
      ? darkMode
        ? "bg-emerald-500/15 text-emerald-300"
        : "bg-emerald-50 text-emerald-700"
      : darkMode
      ? "bg-indigo-500/15 text-indigo-300"
      : "bg-indigo-50 text-indigo-700";

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.18 }}
      className={`group flex flex-col justify-between rounded-2xl border p-3.5 transition-colors ${cardBg}`}
    >
      <div>
        <div
          className={`relative flex h-52 w-full flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br p-3.5 text-white ${book.coverGradient}`}
        >
          {coverSrc && (
            <>
              <img
                src={coverSrc}
                alt={`${book.title} cover`}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/30"
              />
            </>
          )}
          <span className="relative z-10 self-start rounded-full bg-black/45 px-2.5 py-0.5 text-[10px] font-medium tabular-nums text-white/95 backdrop-blur-sm">
            {book.page_count}p
          </span>
          <h3 className="font-display relative z-10 text-base font-semibold leading-snug drop-shadow">
            {book.title}
          </h3>
        </div>

        <div className="mt-3.5 flex items-start justify-between gap-2 px-0.5">
          <div className="min-w-0">
            <h4 className="truncate text-sm font-semibold tracking-tight">
              {book.title}
            </h4>
            <p className={`truncate text-xs ${darkMode ? "text-zinc-400" : "text-zinc-500"}`}>
              {book.author}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${statusStyle}`}>
            {book.status}
          </span>
        </div>
      </div>

      <div className="mt-4 space-y-3 px-0.5">
        <div>
          <div
            className={`mb-1.5 flex justify-between text-[11px] tabular-nums ${
              darkMode ? "text-zinc-400" : "text-zinc-500"
            }`}
          >
            <span>Progress</span>
            <span className="font-medium">{book.progress}%</span>
          </div>
          <ProgressBar value={book.progress} darkMode={darkMode} />
        </div>

        <button
          type="button"
          onClick={onContinue}
          className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
            darkMode
              ? "bg-indigo-600 text-white hover:bg-indigo-500"
              : "bg-zinc-900 text-white hover:bg-zinc-800"
          }`}
        >
          <span>{book.status === "Completed" ? "Review Book" : "Continue Reading"}</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </motion.div>
  );
}
