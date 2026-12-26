import React from "react";

export function ShelfMindLogo({
  size = 36,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="ShelfMind Logo"
    >
      <rect width="40" height="40" rx="11" fill="#4F46E5" />
      {/* Open Book Pages */}
      <path
        d="M11 15.5C11 14.1193 12.1193 13 13.5 13H19.5V27H13.5C12.1193 27 11 25.8807 11 24.5V15.5Z"
        fill="white"
        fillOpacity="0.95"
      />
      <path
        d="M29 15.5C29 14.1193 27.8807 13 26.5 13H20.5V27H26.5C27.8807 27 29 25.8807 29 24.5V15.5Z"
        fill="white"
        fillOpacity="0.82"
      />
      {/* Mind Spark Above Spine */}
      <circle cx="20" cy="9.5" r="2.2" fill="#FCD34D" />
    </svg>
  );
}
