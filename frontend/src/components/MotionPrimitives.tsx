"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  motion,
  useInView,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";

const PARTICLE_SEEDS = [
  { left: "8%", top: "22%", size: 4, delay: 0, dur: 6.5 },
  { left: "18%", top: "74%", size: 3, delay: 0.8, dur: 7.2 },
  { left: "34%", top: "18%", size: 5, delay: 1.4, dur: 8.1 },
  { left: "52%", top: "82%", size: 3, delay: 0.4, dur: 6.8 },
  { left: "68%", top: "28%", size: 4, delay: 1.9, dur: 7.6 },
  { left: "82%", top: "66%", size: 5, delay: 0.6, dur: 8.4 },
  { left: "92%", top: "24%", size: 3, delay: 1.2, dur: 6.2 },
  { left: "44%", top: "48%", size: 3, delay: 2.1, dur: 7.9 },
];

export function FloatingParticles({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {PARTICLE_SEEDS.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full bg-indigo-300/40"
          style={{
            left: p.left,
            top: p.top,
            width: p.size,
            height: p.size,
            willChange: "transform, opacity",
          }}
          animate={{
            y: [0, -18, 0],
            opacity: [0.25, 0.75, 0.25],
            scale: [1, 1.35, 1],
          }}
          transition={{
            duration: p.dur,
            delay: p.delay,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      ))}
    </div>
  );
}

export function TiltCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), {
    stiffness: 260,
    damping: 22,
  });
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-7, 7]), {
    stiffness: 260,
    damping: 22,
  });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - rect.left) / rect.width - 0.5);
    my.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleLeave = () => {
    mx.set(0);
    my.set(0);
  };

  return (
    <motion.div
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        rotateX,
        rotateY,
        transformPerspective: 900,
        willChange: "transform",
      }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function CountUp({
  value,
  suffix = "",
  duration = 0.85,
  className = "",
}: {
  value: number;
  suffix?: string;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    const from = 0;
    const to = Number.isFinite(value) ? value : 0;
    const isFloat = !Number.isInteger(to);
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / (duration * 1000));
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (to - from) * eased;
      setDisplay(isFloat ? Math.round(current * 10) / 10 : Math.round(current));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, inView, duration]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {display}
      {suffix}
    </span>
  );
}

export function AudioWave({
  active = false,
  className = "",
}: {
  active?: boolean;
  className?: string;
}) {
  const bars = [0.4, 0.9, 0.6, 1.0, 0.5, 0.8, 0.45];
  return (
    <div
      aria-hidden="true"
      className={`inline-flex h-5 items-center gap-[3px] ${className}`}
    >
      {bars.map((peak, i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-indigo-500"
          style={{ height: 18, transformOrigin: "center", willChange: "transform" }}
          animate={
            active
              ? { scaleY: [0.25, peak, 0.35, peak * 0.8, 0.25] }
              : { scaleY: 0.25 }
          }
          transition={
            active
              ? {
                  duration: 0.85 + (i % 3) * 0.18,
                  repeat: Infinity,
                  delay: i * 0.08,
                  ease: "easeInOut",
                }
              : { duration: 0.25 }
          }
        />
      ))}
    </div>
  );
}

const CONFETTI_COLORS = [
  "#4F46E5",
  "#818CF8",
  "#F59E0B",
  "#10B981",
  "#EC4899",
  "#38BDF8",
];

const CONFETTI_PIECES = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2;
  const dist = 90 + (i % 5) * 38;
  return {
    id: i,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist - 40,
    rot: (i * 57) % 360,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: 6 + (i % 3) * 3,
    delay: (i % 6) * 0.03,
  };
});

export function ConfettiBurst({ trigger }: { trigger: boolean }) {
  if (!trigger) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
    >
      {CONFETTI_PIECES.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: 0 }}
          animate={{
            x: p.x,
            y: p.y + 180,
            opacity: 0,
            scale: 1,
            rotate: p.rot + 240,
          }}
          transition={{
            duration: 1.25,
            delay: p.delay,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="absolute rounded-sm"
          style={{
            width: p.size,
            height: p.size * 0.65,
            backgroundColor: p.color,
            willChange: "transform, opacity",
          }}
        />
      ))}
    </div>
  );
}
