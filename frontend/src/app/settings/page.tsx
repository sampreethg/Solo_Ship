"use client";

import React, { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { useApp } from "@/components/AppProvider";
import { SARVAM_LANGUAGES, SupportedLanguage } from "@/lib/api";

export default function SettingsPage() {
  const {
    profile,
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
    savePreferences,
  } = useApp();

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const cardBg = darkMode
    ? "bg-slate-900 border-slate-800 text-slate-100"
    : "bg-white border-slate-200/70 text-slate-900";
  const mutedText = darkMode ? "text-slate-400" : "text-slate-500";
  const inputBg = darkMode
    ? "border-slate-700 bg-slate-950 text-white"
    : "border-slate-200 bg-[#F7F8FC] text-slate-900";

  const flashSaved = (label: string) => {
    setErrorMsg("");
    setStatusMsg(label);
    setTimeout(() => setStatusMsg(""), 2200);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setErrorMsg("");
    try {
      await savePreferences({ language, darkMode });
      flashSaved("Preferences saved ✓");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not sync preferences to server."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-5">
        <PageHeader
          title="Settings"
          subtitle="Anonymous preferences — no email, phone, or personal data required."
          darkMode={darkMode}
        />

        {statusMsg && (
          <div
            role="status"
            className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
          >
            {statusMsg}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300"
          >
            {errorMsg}
          </div>
        )}

        {/* Read-only Anonymous Identity */}
        <div className={`space-y-3 rounded-2xl border p-5 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Reader Identity</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3 w-3" /> Zero-PII Handle
            </span>
          </div>
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${inputBg}`}>
            <div>
              <p className="text-sm font-extrabold tracking-tight">@{profile.username}</p>
              <p className={`text-[11px] ${mutedText}`}>
                Permanent anonymous handle used across leaderboards and private rooms.
              </p>
            </div>
            <span className={`text-[11px] font-semibold tabular-nums ${mutedText}`}>
              {profile.streak_days}d streak · {profile.verified_sessions} verified
            </span>
          </div>
        </div>

        {/* Audio Narration */}
        <div className={`space-y-4 rounded-2xl border p-5 shadow-[0_2px_12px_rgba(30,22,69,0.05)] ${cardBg}`}>
          <h2 className="text-sm font-bold">Audio Narration</h2>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Preferred Language</p>
              <p className={`text-[11px] ${mutedText}`}>Used by Bulbul section narration</p>
            </div>
            <select
              aria-label="Preferred Language"
              value={language}
              onChange={(e) => {
                const next = e.target.value as SupportedLanguage;
                setLanguage(next);
                flashSaved(`Language set to ${next} ✓`);
              }}
              className={`rounded-xl border px-3 py-1.5 text-xs outline-none ${inputBg}`}
            >
              {SARVAM_LANGUAGES.map((langOpt) => (
                <option key={langOpt.code} value={langOpt.code}>
                  {langOpt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold">Playback Speed</p>
              <p className={`text-[11px] tabular-nums ${mutedText}`}>{audioSpeed.toFixed(1)}× speed</p>
            </div>
            <input
              aria-label="Playback Speed"
              type="range"
              min={0.8}
              max={1.5}
              step={0.1}
              value={audioSpeed}
              onChange={(e) => {
                const s = Number(e.target.value);
                setAudioSpeed(s);
                flashSaved(`Playback speed set to ${s.toFixed(1)}× ✓`);
              }}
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
              onClick={() => {
                const next = !autoPlayAudio;
                setAutoPlayAudio(next);
                flashSaved(`Auto-play ${next ? "enabled" : "disabled"} ✓`);
              }}
              className={`relative h-6 w-11 rounded-full transition ${
                autoPlayAudio ? "bg-[#352972]" : "bg-slate-300 dark:bg-slate-700"
              }`}
              aria-pressed={autoPlayAudio}
              aria-label="Auto-play Next Section"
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
                onClick={() => {
                  const next = Math.max(12, fontScale - 1);
                  setFontScale(next);
                  flashSaved(`Font size set to ${next}px ✓`);
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${inputBg}`}
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = Math.min(20, fontScale + 1);
                  setFontScale(next);
                  flashSaved(`Font size set to ${next}px ✓`);
                }}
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
                onClick={() => {
                  setDarkMode(false);
                  flashSaved("Light theme active ✓");
                }}
                className={`rounded-lg px-3 py-1 transition ${
                  !darkMode ? "bg-[#352972] text-white" : mutedText
                }`}
              >
                Light
              </button>
              <button
                type="button"
                onClick={() => {
                  setDarkMode(true);
                  flashSaved("Dark theme active ✓");
                }}
                className={`rounded-lg px-3 py-1 transition ${
                  darkMode ? "bg-[#352972] text-white" : mutedText
                }`}
              >
                Dark
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAll}
              className="rounded-xl bg-[#352972] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#251C54] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
