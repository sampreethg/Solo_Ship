"use client";

import React, { useRef, useState } from "react";
import { Loader2, Mic, Square } from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "";

export interface VoiceTranscribeResult {
  original_transcript: string;
  english_text: string;
  detected_language: string;
  stt_model: string;
  translation_model: string;
  mode: string;
  message?: string;
}

export function MicRecallButton({
  languageCode = "unknown",
  onResult,
  darkMode = false,
}: {
  languageCode?: string;
  onResult: (res: VoiceTranscribeResult) => void;
  darkMode?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    setError("");
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Microphone is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (blob.size < 500) {
          setError("Recording too short. Speak clearly and try again.");
          return;
        }
        setProcessing(true);
        try {
          const fd = new FormData();
          fd.append("file", blob, "recall.webm");
          fd.append("language_code", languageCode);
          const res = await fetch(`${API_BASE}/api/recall/transcribe`, {
            method: "POST",
            credentials: "include",
            body: fd,
          });
          if (!res.ok) {
            setError(`Transcription failed (HTTP ${res.status}).`);
            return;
          }
          const data = (await res.json()) as VoiceTranscribeResult;
          if (!data.english_text && !data.original_transcript) {
            setError(data.message || "Could not detect speech.");
            return;
          }
          onResult(data);
        } catch {
          setError("Network error while transcribing audio.");
        } finally {
          setProcessing(false);
        }
      };
      mediaRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone permission denied.");
    }
  };

  const stopRecording = () => {
    if (mediaRef.current && mediaRef.current.state !== "inactive") {
      mediaRef.current.stop();
    }
    setRecording(false);
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={processing}
        onClick={recording ? stopRecording : startRecording}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition disabled:opacity-50 ${
          recording
            ? "border-rose-500/50 bg-rose-500/15 text-rose-600 dark:text-rose-300 animate-pulse"
            : darkMode
            ? "border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        }`}
        title="Speak your answer in any language — translated to English via Saaras V4 + Mayura"
      >
        {processing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Translating to English…</span>
          </>
        ) : recording ? (
          <>
            <Square className="h-3 w-3 fill-current" />
            <span>Stop & Translate</span>
          </>
        ) : (
          <>
            <Mic className="h-3.5 w-3.5 text-indigo-500" />
            <span>Speak Answer</span>
          </>
        )}
      </button>
      {error && <span className="text-[11px] text-rose-500">{error}</span>}
    </div>
  );
}
