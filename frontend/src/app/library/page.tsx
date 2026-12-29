"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, X } from "lucide-react";
import { api, SARVAM_LANGUAGES, SupportedLanguage } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { BookCard } from "@/components/BookCard";
import { useApp } from "@/components/AppProvider";

type Filter = "All" | "Reading" | "Completed";
const MAX_PDF_BYTES = 10 * 1024 * 1024;

export default function LibraryPage() {
  const router = useRouter();
  const { books, addBook, setSelectedBookId, refreshProgress, markSectionViewed, darkMode } = useApp();
  const [filter, setFilter] = useState<Filter>("All");
  const [showUpload, setShowUpload] = useState(false);

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [sourceLang, setSourceLang] = useState<SupportedLanguage>("en-IN");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  const filtered = books.filter((b) =>
    filter === "All" ? true : b.status === filter
  );

  const handleFileChange = (selected: File | null) => {
    setUploadError("");
    setUploadSuccess("");
    if (!selected) {
      setFile(null);
      return;
    }
    const isPdfMime =
      selected.type === "application/pdf" || selected.type === "application/x-pdf";
    const isPdfExt = selected.name.toLowerCase().endsWith(".pdf");
    if (!isPdfMime && !isPdfExt) {
      setFile(null);
      setUploadError("Please select a valid .pdf file.");
      return;
    }
    if (selected.size === 0) {
      setFile(null);
      setUploadError("The selected PDF file is empty.");
      return;
    }
    if (selected.size > MAX_PDF_BYTES) {
      setFile(null);
      setUploadError("PDF exceeds the 10 MB upload limit.");
      return;
    }
    setFile(selected);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError("");
    setUploadSuccess("");
    if (!title.trim()) {
      setUploadError("Enter a book or chapter title.");
      return;
    }
    if (!file) {
      setUploadError("Select a valid PDF file (max 10 MB).");
      return;
    }

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("title", title.trim());
      fd.append("author", author.trim() || "Public Domain");
      fd.append("source_language", sourceLang);
      fd.append("file", file);

      const created = await api.ingestBookPdf(fd);
      addBook(created);
      await refreshProgress();
      setTitle("");
      setAuthor("");
      setFile(null);
      setShowUpload(false);
      setUploadSuccess(`"${created.title}" extracted (${created.sections.length} section(s)) and added to your library.`);
    } catch (err) {
      setUploadError(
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
              onClick={() => {
                setShowUpload((v) => !v);
                setUploadError("");
              }}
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
                      ? "bg-zinc-900 text-white dark:bg-indigo-600"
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

      {uploadSuccess && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          <span>{uploadSuccess}</span>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="underline hover:opacity-80"
          >
            Open in Reader →
          </button>
        </div>
      )}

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
              PDFs up to 10 MB are extracted for reading & recall — the raw file is never stored or exposed.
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
              {SARVAM_LANGUAGES.map((langOpt) => (
                <option key={langOpt.code} value={langOpt.code}>
                  {langOpt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              className="text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-600 dark:file:text-indigo-300"
            />
            <button
              type="submit"
              disabled={uploading}
              className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-indigo-600"
            >
              {uploading ? "Extracting with Document AI…" : "Extract & Add to Library"}
            </button>
          </div>
          {uploadError && (
            <p role="alert" className="text-xs font-medium text-rose-500">
              {uploadError}
            </p>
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
              if (book.sections[0]) {
                markSectionViewed(book.book_id, book.sections[0].section_id);
              }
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
