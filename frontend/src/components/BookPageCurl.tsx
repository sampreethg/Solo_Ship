"use client";

import React, { useEffect, useRef, useState } from "react";
import { api, BookSection } from "@/lib/api";

interface BookPageCurlProps {
  bookId: string;
  bookTitle: string;
  sections: BookSection[];
  activeIndex: number;
  onPageChange: (nextIndex: number) => void;
  fontScale: number;
  darkMode: boolean;
  expanded: boolean;
  fullscreen?: boolean;
  username: string;
}

export function BookPageCurl({
  bookId,
  bookTitle,
  sections,
  activeIndex,
  onPageChange,
  fontScale,
  darkMode,
  expanded,
  fullscreen = false,
  username,
}: BookPageCurlProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const flipRef = useRef<{
    flip: (page: number) => void;
    getCurrentPageIndex: () => number;
    destroy: () => void;
    on: (event: string, cb: (e: { data: number }) => void) => void;
  } | null>(null);
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;

  const [texts, setTexts] = useState<Record<string, string>>({});
  const [reducedMotion, setReducedMotion] = useState(false);

  // Respect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);

  // Reset cached section texts when switching books
  useEffect(() => {
    setTexts({});
  }, [bookId]);

  // Fetch active section + preload adjacent sections so curled pages already have text
  useEffect(() => {
    if (!bookId || sections.length === 0) return;
    const indices = [activeIndex, activeIndex + 1, activeIndex - 1].filter(
      (i) => i >= 0 && i < sections.length
    );

    let cancelled = false;
    indices.forEach((idx) => {
      const sec = sections[idx];
      if (!sec) return;
      if (sec.text) {
        setTexts((prev) => (prev[sec.section_id] ? prev : { ...prev, [sec.section_id]: sec.text }));
        return;
      }
      if (texts[sec.section_id]) return;
      api
        .getBookSection(bookId, sec.section_id)
        .then((res) => {
          if (!cancelled && res.text) {
            setTexts((prev) => ({ ...prev, [sec.section_id]: res.text }));
          }
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, activeIndex, sections.length]);

  // Initialize StPageFlip whenever book changes or motion setting changes
  useEffect(() => {
    if (reducedMotion || !containerRef.current || sections.length === 0) return;
    let disposed = false;

    (async () => {
      const mod = await import("page-flip");
      const PageFlip = mod.PageFlip;
      if (disposed || !containerRef.current) return;

      const pages = containerRef.current.querySelectorAll<HTMLElement>(".sm-curl-page");
      if (pages.length === 0) return;

      const targetHeight = fullscreen
        ? Math.max(420, Math.min(760, window.innerHeight - 190))
        : expanded
        ? 440
        : 340;

      const pageFlip = new PageFlip(containerRef.current, {
        width: fullscreen ? 640 : 560,
        height: targetHeight,
        size: "stretch",
        minWidth: 260,
        maxWidth: fullscreen ? 1100 : 960,
        minHeight: fullscreen ? 360 : expanded ? 340 : 260,
        maxHeight: fullscreen ? 820 : expanded ? 580 : 440,
        drawShadow: true,
        maxShadowOpacity: darkMode ? 0.45 : 0.25,
        flippingTime: 650,
        usePortrait: true,
        startPage: Math.max(0, Math.min(sections.length - 1, activeIndex)),
        autoSize: true,
        showPageCorners: true,
        useMouseEvents: true,
        mobileScrollSupport: true,
      });

      pageFlip.loadFromHTML(pages);
      pageFlip.on("flip", (e: { data: number }) => {
        if (typeof e.data === "number") {
          onPageChangeRef.current(e.data);
        }
      });

      flipRef.current = pageFlip;
    })();

    return () => {
      disposed = true;
      try {
        flipRef.current?.destroy();
      } catch {
        // Ignore teardown issues on fast unmount
      }
      flipRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, sections.length, reducedMotion, expanded, fullscreen, darkMode]);

  // Sync external navigation (Next/Previous buttons or dropdown) into the page curl
  useEffect(() => {
    const inst = flipRef.current;
    if (!inst) return;
    if (inst.getCurrentPageIndex() !== activeIndex) {
      try {
        inst.flip(activeIndex);
      } catch {
        // Ignore if page index is out of bounds during book switch
      }
    }
  }, [activeIndex]);

  const pageSurface = darkMode
    ? "bg-[#14141A] border-zinc-800/90 text-zinc-200"
    : "bg-white border-zinc-200/90 text-zinc-800";

  if (reducedMotion) {
    const current = sections[activeIndex] || sections[0];
    const body = current ? texts[current.section_id] || current.text : "";
    return (
      <div className={`relative rounded-xl border p-4 ${pageSurface}`}>
        <p
          className={`leading-relaxed ${expanded ? "min-h-[220px]" : "min-h-[140px]"}`}
          style={{ fontSize: `${fontScale}px` }}
        >
          {body || "Loading section…"}
        </p>
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute bottom-2 right-3 text-[10px] font-medium tracking-wider opacity-[0.2]"
        >
          ShelfMind — @{username}
        </div>
      </div>
    );
  }

  return (
    <div className={fullscreen ? "flex h-full min-h-0 flex-col gap-1.5" : "space-y-1.5"}>
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-zinc-200/70 dark:border-zinc-800/80 ${
          fullscreen ? "flex-1 min-h-0" : ""
        }`}
      >
        <div
          ref={containerRef}
          key={`${bookId}-${fullscreen ? "fs" : expanded ? "exp" : "std"}-${darkMode ? "d" : "l"}`}
          className="h-full w-full"
        >
          {sections.map((sec, idx) => {
            const body = texts[sec.section_id] || sec.text;
            return (
              <div
                key={sec.section_id}
                className={`sm-curl-page relative h-full w-full overflow-hidden border p-4 sm:p-5 ${pageSurface}`}
              >
                <div className="flex h-full flex-col justify-between">
                  <div className="mb-2 flex items-center justify-between text-[10px] font-medium tracking-wide opacity-60">
                    <span className="truncate">{bookTitle}</span>
                    <span className="shrink-0 tabular-nums">{sec.title}</span>
                  </div>

                  <div className="flex-1 overflow-y-auto pr-1">
                    <p
                      className="leading-relaxed"
                      style={{ fontSize: `${fontScale}px` }}
                    >
                      {body || "Loading section…"}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[10px] font-medium opacity-40">
                    <span className="select-none">ShelfMind — @{username}</span>
                    <span className="tabular-nums">
                      p. {sec.page_start}–{sec.page_end} ({idx + 1}/{sections.length})
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div
        className={`flex items-center justify-between text-[10px] ${
          darkMode ? "text-zinc-500" : "text-zinc-400"
        }`}
      >
        <span>{fullscreen ? "Press Esc or click Exit to close" : ""}</span>
        <span>Drag or click a page corner to curl</span>
      </div>
    </div>
  );
}
