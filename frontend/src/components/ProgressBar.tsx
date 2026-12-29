"use client";

import React from "react";

export function ProgressBar({
  value,
  darkMode = false,
  className = "",
}: {
  value: number;
  darkMode?: boolean;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className={`h-1.5 w-full overflow-hidden rounded-full ${
        darkMode ? "bg-zinc-800" : "bg-zinc-200/80"
      } ${className}`}
    >
      <div
        className="h-full rounded-full bg-indigo-500 transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
