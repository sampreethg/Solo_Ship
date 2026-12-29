"use client";

import React from "react";

export function PageHeader({
  title,
  subtitle,
  action,
  darkMode = false,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  darkMode?: boolean;
}) {
  return (
    <div
      className={`mb-7 flex flex-wrap items-end justify-between gap-4 border-b pb-5 ${
        darkMode ? "border-zinc-800/80" : "border-zinc-200/80"
      }`}
    >
      <div className="max-w-2xl">
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p
          className={`mt-1 text-sm leading-relaxed ${
            darkMode ? "text-zinc-400" : "text-zinc-500"
          }`}
        >
          {subtitle}
        </p>
      </div>
      {action}
    </div>
  );
}
