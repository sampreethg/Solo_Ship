"use client";

import React from "react";
import { BookSection, NarrateResponse, SupportedLanguage } from "@/lib/api";

interface Props {
  section: BookSection | undefined;
  language: SupportedLanguage;
  narration: NarrateResponse | null;
  loading: boolean;
  onNarrate: () => void;
}

const LANG_LABEL: Record<SupportedLanguage, string> = {
  "en-IN": "English",
  "hi-IN": "Hindi",
  "ta-IN": "Tamil",
};

export function AudioNarratorBar({
  section,
  language,
  narration,
  loading,
  onNarrate,
}: Props) {
  return (
    <div className="rounded-lg border border-[#E9E9E7] bg-[#F7F6F3] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#787774]">
            Audio Narration • {LANG_LABEL[language]}
          </p>
          <p className="truncate text-sm font-semibold text-[#191919]">
            {section ? section.title : "Select a book section"}
          </p>
        </div>
        <button
          onClick={onNarrate}
          disabled={!section || loading}
          className="rounded-md border border-[#E9E9E7] bg-white px-3 py-1.5 text-xs font-medium text-[#191919] shadow-sm transition hover:bg-[#FBFBFA] disabled:opacity-50"
        >
          {loading ? "Preparing..." : `Narrate (${LANG_LABEL[language]})`}
        </button>
      </div>

      {narration && (
        <div className="mt-3 space-y-2 border-t border-[#E9E9E7] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#787774]">
            <span>
              Mode: <strong className="font-medium text-[#191919]">{narration.mode}</strong>
              {narration.cached ? " • cached" : ""}
            </span>
            {narration.message && <span>{narration.message}</span>}
          </div>
          {(narration.audio_url || narration.audio_base64) && (
            <audio
              controls
              className="h-9 w-full"
              src={narration.audio_url || `data:audio/wav;base64,${narration.audio_base64}`}
            />
          )}
          <details className="group rounded-md border border-[#E9E9E7] bg-white px-3 py-2 text-xs">
            <summary className="cursor-pointer select-none font-medium text-[#191919] list-none flex items-center gap-1.5">
              <span className="inline-block text-[10px] text-[#787774] transition-transform group-open:rotate-90">
                ▸
              </span>
              Section transcript
            </summary>
            <p className="mt-2 leading-relaxed text-[#4A4945]">
              {narration.translated_text}
            </p>
          </details>
        </div>
      )}
    </div>
  );
}
