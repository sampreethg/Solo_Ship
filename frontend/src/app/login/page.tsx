"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ShelfMindLogo } from "@/components/ShelfMindLogo";
import { api, AuthUserResponse, SARVAM_LANGUAGES } from "@/lib/api";

type Mode = "login" | "register" | "reset";

function evalPassword(pw: string) {
  const checks = {
    len: pw.length >= 10,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    digit: /\d/.test(pw),
  };
  const score = Object.values(checks).filter(Boolean).length;
  return { checks, score, valid: score === 4 };
}

function getSafeNextPath(rawNext: string | null): string {
  if (!rawNext) return "/";
  const trimmed = rawNext.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return "/";
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { hydrateAfterAuth } = useApp();

  const initialMode = useMemo<Mode>(() => {
    const m = searchParams.get("mode")?.toLowerCase();
    if (m === "register" || m === "reset") return m;
    return "login";
  }, [searchParams]);

  const safeNext = useMemo(
    () => getSafeNextPath(searchParams.get("next")),
    [searchParams]
  );

  const [mode, setMode] = useState<Mode>(initialMode);
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [preferredLang, setPreferredLang] = useState("en");
  const [showPw, setShowPw] = useState(false);

  const [error, setError] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const [loading, setLoading] = useState(false);

  // One-time recovery code display after Register or Reset
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [pendingUser, setPendingUser] = useState<AuthUserResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const pwState = useMemo(() => evalPassword(password), [password]);

  const fail = (message: string) => {
    setError(message);
    setShakeKey((k) => k + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if ((mode === "register" || mode === "reset") && !pwState.valid) {
      fail("Password must be 10+ characters with uppercase, lowercase, and a number.");
      return;
    }

    setLoading(true);
    try {
      let data: AuthUserResponse;
      if (mode === "register") {
        data = await api.register({
          username: username.trim(),
          password,
          preferred_lang: preferredLang,
        });
      } else if (mode === "reset") {
        data = await api.resetPassword({
          username: username.trim(),
          recovery_code: recoveryInput.trim(),
          new_password: password,
        });
      } else {
        data = await api.login({
          username: username.trim(),
          password,
        });
      }

      if (data.recovery_code) {
        setPendingUser(data);
        setIssuedCode(data.recovery_code);
        return;
      }

      await hydrateAfterAuth(data);
      router.replace(safeNext);
    } catch (err) {
      fail(err instanceof Error ? err.message : "Could not reach the backend server.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSavedCode = async () => {
    if (pendingUser) {
      try {
        await hydrateAfterAuth(pendingUser);
      } catch {
        // Fallback hard nav if hydration fails
      }
    }
    router.replace(safeNext);
  };

  const copyCode = () => {
    if (!issuedCode) return;
    navigator.clipboard?.writeText(issuedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDemoJudge = async () => {
    setError("");
    setLoading(true);
    try {
      const user = await api.demoLogin();
      await hydrateAfterAuth(user);
      router.replace(safeNext);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Demo login unavailable right now."
      );
      setShakeKey((k) => k + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-[100svh] items-center justify-center overflow-x-clip bg-[#070709] p-4 text-zinc-100">
      {/* Ambient obsidian-indigo glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(79,70,229,0.26),transparent_60%)]"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-md rounded-3xl border border-white/[0.12] bg-[#0B0B10]/85 p-6 shadow-[0_24px_70px_rgba(0,0,0,0.6)] backdrop-blur-2xl sm:p-8"
      >
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <ShelfMindLogo size={38} className="shrink-0" />
            <div>
              <h1 className="font-display text-lg font-semibold tracking-tight text-white">
                ShelfMind
              </h1>
              <p className="text-[11px] text-zinc-400">
                Read · Recall · Rise · Zero PII
              </p>
            </div>
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
            <ShieldCheck className="h-3 w-3" /> Secured
          </span>
        </div>

        {/* One-time Recovery Code Screen */}
        {issuedCode ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-4"
          >
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4">
              <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-amber-200">
                <KeyRound className="h-4 w-4" />
                Save your one-time recovery code
              </div>
              <p className="text-[11px] leading-relaxed text-amber-100/80">
                Because ShelfMind collects zero email or phone data, this code is the{" "}
                <strong>only</strong> way to reset your password. It will not be shown again.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/15 bg-black/50 px-4 py-3">
              <code className="font-mono text-base font-bold tracking-widest text-white">
                {issuedCode}
              </code>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            <button
              type="button"
              onClick={handleConfirmSavedCode}
              className="w-full rounded-xl bg-indigo-500 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
            >
              I saved it — Continue →
            </button>
          </motion.div>
        ) : (
          <>
            {/* Sliding Mode Tabs */}
            <div className="relative mb-5 grid grid-cols-3 rounded-xl border border-white/10 bg-black/40 p-1 text-xs font-semibold">
              {(["login", "register", "reset"] as Mode[]).map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      setError("");
                    }}
                    className={`relative z-10 rounded-lg py-1.5 capitalize transition-colors ${
                      active ? "text-zinc-950" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="auth-mode-pill"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                        className="absolute inset-0 -z-10 rounded-lg bg-white shadow-sm"
                      />
                    )}
                    {m === "reset" ? "Reset" : m}
                  </button>
                );
              })}
            </div>

            <motion.form
              key={shakeKey}
              initial={shakeKey > 0 ? { x: -6 } : false}
              animate={shakeKey > 0 ? { x: [-6, 6, -4, 4, 0] } : undefined}
              transition={{ duration: 0.3 }}
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                  Username (anonymous handle)
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. night_reader"
                  className="w-full rounded-xl border border-white/12 bg-black/45 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-indigo-400"
                />
              </div>

              <AnimatePresence mode="wait">
                {mode === "reset" && (
                  <motion.div
                    key="reset-code"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                      One-time Recovery Code
                    </label>
                    <input
                      type="text"
                      required
                      value={recoveryInput}
                      onChange={(e) => setRecoveryInput(e.target.value)}
                      placeholder="SM-XXXX-XXXX-XXXX"
                      className="w-full rounded-xl border border-white/12 bg-black/45 px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder-zinc-500 outline-none transition focus:border-indigo-400"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <div>
                <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                  {mode === "reset" ? "New Password" : "Password"}
                </label>
                <div className="relative">
                  <input
                    type={showPw ? "text" : "password"}
                    required
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "login" ? "Enter your password" : "10+ chars, upper, lower, number"}
                    className="w-full rounded-xl border border-white/12 bg-black/45 px-3.5 py-2.5 pr-10 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {/* Live password strength meter on Register & Reset */}
                {(mode === "register" || mode === "reset") && password.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((lvl) => (
                        <span
                          key={lvl}
                          className={`h-1 rounded-full transition-colors ${
                            pwState.score >= lvl
                              ? pwState.score === 4
                                ? "bg-emerald-400"
                                : pwState.score >= 3
                                ? "bg-amber-400"
                                : "bg-rose-400"
                              : "bg-white/10"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
                      <CheckLabel ok={pwState.checks.len} text="10+ characters" />
                      <CheckLabel ok={pwState.checks.upper} text="Uppercase letter" />
                      <CheckLabel ok={pwState.checks.lower} text="Lowercase letter" />
                      <CheckLabel ok={pwState.checks.digit} text="At least 1 number" />
                    </div>
                  </div>
                )}
              </div>

              {mode === "register" && (
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                    Preferred Narration Language
                  </label>
                  <select
                    value={preferredLang}
                    onChange={(e) => setPreferredLang(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-black/45 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-indigo-400"
                  >
                    {SARVAM_LANGUAGES.map((langOpt) => (
                      <option key={langOpt.dbCode} value={langOpt.dbCode}>
                        {langOpt.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {error && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </p>
              )}

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-indigo-500 py-3 text-sm font-semibold text-white shadow-[0_0_24px_rgba(99,102,241,0.3)] transition hover:bg-indigo-400 disabled:opacity-50"
              >
                {loading
                  ? "Securing session..."
                  : mode === "register"
                  ? "Create Anonymous Account"
                  : mode === "reset"
                  ? "Reset Password & Sign In"
                  : "Sign In"}
              </motion.button>
            </motion.form>

            <div className="my-4 flex items-center gap-3 text-[11px] text-zinc-500">
              <span className="h-px flex-1 bg-white/10" />
              <span>or</span>
              <span className="h-px flex-1 bg-white/10" />
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={handleDemoJudge}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-400/35 bg-indigo-500/10 py-2.5 text-xs font-semibold text-indigo-200 transition hover:border-indigo-400/60 hover:bg-indigo-500/20 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
              <span>Try as Hackathon Judge</span>
            </motion.button>
            <p className="mt-1.5 text-center text-[10px] text-zinc-500">
              One-click demo account (@hackathon_judge) · No signup required
            </p>

            <div className="mt-5 flex items-center justify-between text-[11px] text-zinc-400">
              <Link
                href="/"
                className="inline-flex items-center gap-1 transition hover:text-white"
              >
                <ArrowLeft className="h-3 w-3" /> Back to Home
              </Link>
              <span>No email · No phone</span>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#070709]" />}>
      <LoginPageContent />
    </Suspense>
  );
}

function CheckLabel({ ok, text }: { ok: boolean; text: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${ok ? "text-emerald-300" : "text-zinc-500"}`}>
      <Check className="h-2.5 w-2.5" />
      {text}
    </span>
  );
}
