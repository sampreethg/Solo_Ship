"use client";

import React, { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { useApp } from "@/components/AppProvider";
import { SupportedLanguage } from "@/lib/api";

export default function SettingsPage() {
  const {
    profile,
    updateUsername,
    language,
    setLanguage,
    audioSpeed,
    setAudioSpeed,
    autoPlayAudio,
    setAutoPlayAudio,
    fontScale,
    setFontScale,
    darkMode,
    setDarkMode,
  } = useApp();

  const [username, setUsername] = useState(profile.username);
  const [saved, setSaved] = useState(false);

  const cardBg = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/70 text-slate-900";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-500";
  const inputBg = darkMode
    ? "border-slate-700 bg-slate-950 text-white"
    : "border-slate-200 bg-[#F7F8FC] text-slate-900";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUsername(username);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-5">
        <PageHeader
          title="Settings"
          subtitle="Anonymous preferences — no email, phone, or personal data required."
          darkMode={darkMode}
        />

        {/* Identity */}
        <form
          onSubmit={handleSave}
          className={`space-y-3 rounded-2xl border p-5 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}
        >
          <h2 className="text-sm font-bold">Reader Identity</h2>
          <p className={`text-xs ${mutedText}`}>
            Your handle is the only identifier used on leaderboards.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={`min-w-[200px] flex-1 rounded-xl border px-3 py-2 text-sm outline-none focus:border-[#352972] ${inputBg}`}
            />
            <button
              type="submit"
              className="rounded-xl bg-[#352972] px-4 py-2 text-xs font-semibold text-white hover:bg-[#251C54]"
            >
              {saved ? "Saved ✓" : "Save Username"}
            </button>
          </div>
        </form>

        {/* Audio Narration */}
        <div className={`space-y-4 rounded-2xl border p-5 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
          <h2 className="text-sm font-bold">Audio Narration</h2>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Preferred Language</p>
              <p className={`text-[11px] ${mutedText}`}>Used by Bulbul section narration</p>
            </div>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
              className={`rounded-xl border px-3 py-1.5 text-xs outline-none ${inputBg}`}
            >
              <option value="en-IN">English (en-IN)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
              <option value="ta-IN">Tamil (ta-IN)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Playback Speed</p>
              <p className={`text-[11px] tabular-nums ${mutedText}`}>{audioSpeed.toFixed(1)}× speed</p>
            </div>
            <input
              type="range"
              min={0.8}
              max={1.5}
              step={0.1}
              value={audioSpeed}
              onChange={(e) => setAudioSpeed(Number(e.target.value))}
              className="w-36 accent-[#352972]"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Auto-play Next Section</p>
              <p className={`text-[11px] ${mutedText}`}>Continue audio when advancing pages</p>
            </div>
            <button
              type="button"
              onClick={() => setAutoPlayAudio(!autoPlayAudio)}
              className={`relative h-6 w-11 rounded-full transition ${
                autoPlayAudio ? "bg-[#352972]" : "bg-slate-300 dark:bg-slate-700"
              }`}
              aria-pressed={autoPlayAudio}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
                  autoPlayAudio ? "left-5" : "left-0.5"
                }`}
              />
            </button>
          </div>
        </div>

        {/* Reading & Theme */}
        <div className={`space-y-4 rounded-2xl border p-5 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
          <h2 className="text-sm font-bold">Reading & Appearance</h2>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Reader Font Size</p>
              <p className={`text-[11px] tabular-nums ${mutedText}`}>{fontScale}px</p>
            </div>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFontScale(Math.max(12, fontScale - 1))}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${inputBg}`}
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontScale(Math.min(20, fontScale + 1))}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${inputBg}`}
              >
                A+
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Theme</p>
              <p className={`text-[11px] ${mutedText}`}>Switch between light and dark canvas</p>
            </div>
            <div className={`inline-flex rounded-xl border p-0.5 text-xs font-semibold ${inputBg}`}>
              <button
                type="button"
                onClick={() => setDarkMode(false)}
                className={`rounded-lg px-3 py-1 transition ${
                  !darkMode ? "bg-[#352972] text-white" : mutedText
                }`}
              >
                Light
              </button>
              <button
                type="button"
                onClick={() => setDarkMode(true)}
                className={`rounded-lg px-3 py-1 transition ${
                  darkMode ? "bg-[#352972] text-white" : mutedText
                }`}
              >
                Dark
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
