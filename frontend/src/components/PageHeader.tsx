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
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        <p className={`mt-0.5 text-sm ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
          {subtitle}
        </p>
      </div>
      {action}
    </div>
  );
}
