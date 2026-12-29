import React from "react";

export function ShelfMindLogo({
  size = 36,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src="/logo.png"
      alt="SoloShip Logo"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`rounded-xl object-cover ${className}`}
    />
  );
}
