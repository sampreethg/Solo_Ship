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
      className={`h-2 w-full overflow-hidden rounded-full ${
        darkMode ? "bg-slate-800" : "bg-[#EEF0F8]"
      } ${className}`}
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-[#352972] to-[#5B9BF0] transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
