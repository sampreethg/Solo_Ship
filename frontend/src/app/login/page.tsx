"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { ShelfMindLogo } from "@/components/ShelfMindLogo";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "";

export default function LoginPage() {
  const router = useRouter();
  const { updateUsername } = useApp();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [preferredLang, setPreferredLang] = useState("en");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          preferred_lang: preferredLang,
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        let detail = "";
        try {
          const data = JSON.parse(text);
          detail = data.detail || "";
        } catch {
          // Non-JSON response (e.g. HTML 500/404 from Vercel)
        }
        setError(
          detail ||
            `Authentication failed (HTTP ${res.status})${
              text && text.length < 180 ? `: ${text}` : ""
            }`
        );
        return;
      }
      const data = await res.json();
      await updateUsername(data.username);
      window.location.href = "/";
    } catch {
      setError("Could not reach the backend server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-white p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-[0_8px_30px_rgba(30,22,69,0.08)]">
        <div className="mb-6 flex items-center gap-3">
          <ShelfMindLogo size={40} className="shrink-0 shadow-sm" />
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
              ShelfMind
            </h1>
            <p className="text-xs text-slate-500">
              Read · Recall · Rise — Zero PII required
            </p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl border border-slate-200 bg-[#F3F4FA] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-lg py-1.5 transition ${
              mode === "login" ? "bg-[#352972] text-white" : "text-slate-500"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`rounded-lg py-1.5 transition ${
              mode === "register" ? "bg-[#352972] text-white" : "text-slate-500"
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Username (anonymous handle)
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. BookVoyager"
              className="w-full rounded-xl border border-slate-200 bg-[#F7F8FC] px-3.5 py-2.5 text-sm outline-none focus:border-[#352972]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border border-slate-200 bg-[#F7F8FC] px-3.5 py-2.5 text-sm outline-none focus:border-[#352972]"
            />
          </div>

          {mode === "register" && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Preferred Narration Language
              </label>
              <select
                value={preferredLang}
                onChange={(e) => setPreferredLang(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-[#F7F8FC] px-3.5 py-2.5 text-sm outline-none focus:border-[#352972]"
              >
                <option value="en">English (en)</option>
                <option value="hi">Hindi (hi)</option>
                <option value="ta">Tamil (ta)</option>
              </select>
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#352972] py-2.5 text-sm font-bold text-white transition hover:bg-[#251C54] disabled:opacity-50"
          >
            {loading
              ? "Please wait..."
              : mode === "register"
              ? "Create Anonymous Account"
              : "Sign In"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500">
          New here?{" "}
          <a href="/welcome" className="font-semibold text-indigo-600 hover:underline">
            See who it’s for & how to use ShelfMind →
          </a>
        </p>
      </div>
    </div>
  );
}
