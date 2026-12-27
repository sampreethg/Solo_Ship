"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, X } from "lucide-react";
import { api, SupportedLanguage } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { BookCard } from "@/components/BookCard";
import { useApp } from "@/components/AppProvider";

type Filter = "All" | "Reading" | "Completed";

export default function LibraryPage() {
  const router = useRouter();
  const { books, addBook, setSelectedBookId, darkMode } = useApp();
  const [filter, setFilter] = useState<Filter>("All");
  const [showUpload, setShowUpload] = useState(false);

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [sourceLang, setSourceLang] = useState<SupportedLanguage>("en-IN");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState("");

  const filtered = books.filter((b) =>
    filter === "All" ? true : b.status === filter
  );

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) {
      setUploadMsg("Enter a book title and select a PDF file.");
      return;
    }
    setUploading(true);
    setUploadMsg("");
    try {
      const fd = new FormData();
      fd.append("title", title.trim());
      fd.append("author", author.trim() || "Public Domain");
      fd.append("source_language", sourceLang);
      fd.append("file", file);

      const created = await api.ingestBookPdf(fd);
      addBook(created);
      setTitle("");
      setAuthor("");
      setFile(null);
      setShowUpload(false);
      router.push("/");
    } catch (err) {
      setUploadMsg(
        err instanceof Error ? err.message : "PDF extraction failed."
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppShell>
      <PageHeader
        title="My Library"
        subtitle="Pick up where you left off or upload a PDF via Sarvam Document AI."
        darkMode={darkMode}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowUpload((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
            >
              {showUpload ? <X className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
              <span>{showUpload ? "Close" : "Upload PDF"}</span>
            </button>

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
                  className={`rounded-lg px-3 py-1.5 transition ${
                    filter === f
                      ? "bg-zinc-900 text-white"
                      : darkMode
                      ? "text-slate-400 hover:text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        }
      />

      {showUpload && (
        <form
          onSubmit={handleUpload}
          className={`mb-5 space-y-3 rounded-2xl border p-5 shadow-sm ${
            darkMode
              ? "border-zinc-800 bg-zinc-900 text-zinc-100"
              : "border-slate-200 bg-white text-slate-900"
          }`}
        >
          <div>
            <h2 className="text-sm font-bold">Upload PDF (Sarvam Document AI)</h2>
            <p className={`text-xs ${darkMode ? "text-zinc-400" : "text-slate-500"}`}>
              Sections are extracted for reading & recall — the raw PDF is never stored or exposed for download.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Book or chapter title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={`rounded-xl border px-3 py-2 text-xs outline-none focus:border-indigo-500 ${
                darkMode ? "border-zinc-700 bg-zinc-950" : "border-slate-200 bg-slate-50"
              }`}
            />
            <input
              type="text"
              placeholder="Author (optional)"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className={`rounded-xl border px-3 py-2 text-xs outline-none focus:border-indigo-500 ${
                darkMode ? "border-zinc-700 bg-zinc-950" : "border-slate-200 bg-slate-50"
              }`}
            />
            <select
              value={sourceLang}
              onChange={(e) => setSourceLang(e.target.value as SupportedLanguage)}
              className={`rounded-xl border px-3 py-2 text-xs outline-none focus:border-indigo-500 ${
                darkMode ? "border-zinc-700 bg-zinc-950" : "border-slate-200 bg-slate-50"
              }`}
            >
              <option value="en-IN">English (en-IN)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
              <option value="ta-IN">Tamil (ta-IN)</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="file"
              accept="application/pdf,.pdf"
              required
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-600 dark:file:text-indigo-300"
            />
            <button
              type="submit"
              disabled={uploading}
              className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-indigo-600"
            >
              {uploading ? "Extracting with Document AI…" : "Extract & Open"}
            </button>
          </div>
          {uploadMsg && (
            <p className="text-xs font-medium text-rose-500">{uploadMsg}</p>
          )}
        </form>
      )}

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
