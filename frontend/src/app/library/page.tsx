"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { BookCard } from "@/components/BookCard";
import { useApp } from "@/components/AppProvider";

type Filter = "All" | "Reading" | "Completed";

export default function LibraryPage() {
  const router = useRouter();
  const { books, setSelectedBookId, darkMode } = useApp();
  const [filter, setFilter] = useState<Filter>("All");

  const filtered = books.filter((b) =>
    filter === "All" ? true : b.status === filter
  );

  return (
    <AppShell>
      <PageHeader
        title="My Library"
        subtitle="Pick up where you left off across your personal shelf."
        darkMode={darkMode}
        action={
          <div
            className={`inline-flex rounded-xl border p-0.5 text-xs font-semibold ${
              darkMode
                ? "border-slate-800 bg-slate-900"
                : "border-slate-200 bg-white shadow-sm"
            }`}
          >
            {(["All", "Reading", "Completed"] as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-lg px-3.5 py-1.5 transition ${
                  filter === f
                    ? "bg-[#352972] text-white"
                    : darkMode
                    ? "text-slate-400 hover:text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filtered.map((book) => (
          <BookCard
            key={book.book_id}
            book={book}
            darkMode={darkMode}
            onContinue={() => {
              setSelectedBookId(book.book_id);
              router.push("/");
            }}
          />
        ))}
      </div>

      {filtered.length === 0 && (
        <div
          className={`rounded-2xl border p-12 text-center text-sm ${
            darkMode
              ? "border-slate-800 bg-slate-900 text-slate-400"
              : "border-slate-200 bg-white text-slate-500"
          }`}
        >
          No books match the “{filter}” filter yet.
        </div>
      )}
    </AppShell>
  );
}
