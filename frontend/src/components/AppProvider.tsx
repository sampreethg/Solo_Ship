"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import { LoadingEdgeGlow } from "./LoadingEdgeGlow";
import {
  api,
  AuthUserResponse,
  BookProgressItem,
  BookRecord,
  localeToDbLanguage,
  normalizeLocaleLanguage,
  SupportedLanguage,
  UserProfile,
} from "@/lib/api";

export interface LibraryBook extends BookRecord {
  progress: number; // 0-100
  status: "Reading" | "Completed" | "New";
  coverGradient: string;
  sectionsViewed: number;
  recallAccuracy: number;
  verifiedSessions: number;
  bookScore: number;
}

const GRADIENTS = [
  "from-amber-300 via-orange-300 to-[#352972]",
  "from-indigo-500 via-[#352972] to-[#1E1645]",
  "from-emerald-400 via-teal-600 to-[#1E1645]",
  "from-rose-400 via-purple-600 to-[#251C54]",
];

const STORAGE_KEYS = {
  theme: "shelfmind_theme",
  lang: "shelfmind_lang",
  fontScale: "shelfmind_font_scale",
  audioSpeed: "shelfmind_audio_speed",
  autoPlay: "shelfmind_autoplay",
  sectionsPrefix: "shelfmind_sections_viewed:",
  nativeAudioPrefix: "shelfmind_native_audio:",
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface AppContextValue {
  profile: UserProfile;
  isAuthenticated: boolean;
  authChecked: boolean;
  logout: () => Promise<void>;
  hydrateAfterAuth: (user: AuthUserResponse) => Promise<void>;
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  audioSpeed: number;
  setAudioSpeed: (s: number) => void;
  autoPlayAudio: boolean;
  setAutoPlayAudio: (v: boolean) => void;
  fontScale: number;
  setFontScale: (n: number) => void;
  darkMode: boolean;
  setDarkMode: (v: boolean) => void;
  savePreferences: (overrides?: {
    language?: SupportedLanguage;
    darkMode?: boolean;
  }) => Promise<void>;
  books: LibraryBook[];
  addBook: (book: BookRecord) => void;
  selectedBookId: string;
  setSelectedBookId: (id: string) => void;
  offline: boolean;
  refreshProfile: (u: UserProfile) => void;
  progressByBook: Record<string, BookProgressItem>;
  refreshProgress: () => Promise<void>;
  markSectionViewed: (bookId: string, sectionId: string) => void;
  usedNativeNarration: boolean;
  markNarrationUsed: (lang: SupportedLanguage) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile>({
    username: "Guest",
    preferred_language: "en-IN",
    books_read: 0,
    recall_accuracy: 0,
    streak_days: 0,
    verified_sessions: 0,
  });
  const [language, setLanguageState] = useState<SupportedLanguage>("en-IN");
  const [audioSpeed, setAudioSpeedState] = useState(1.0);
  const [autoPlayAudio, setAutoPlayAudioState] = useState(false);
  const [fontScale, setFontScaleState] = useState(15);
  const [darkMode, setDarkModeState] = useState(false);

  const [rawBooks, setRawBooks] = useState<BookRecord[]>([]);
  const [selectedBookId, setSelectedBookId] = useState("");
  const [progressByBook, setProgressByBook] = useState<Record<string, BookProgressItem>>({});
  const [sectionsViewedByBook, setSectionsViewedByBook] = useState<Record<string, string[]>>({});
  const [usedNativeNarration, setUsedNativeNarration] = useState(false);

  const [offline, setOffline] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);

  // Sync Tailwind `dark` class on <html>
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", darkMode);
      document.documentElement.style.colorScheme = darkMode ? "dark" : "light";
    }
  }, [darkMode]);

  // Load persisted client preferences immediately on mount
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
      if (savedTheme === "dark") setDarkModeState(true);
      else if (savedTheme === "light") setDarkModeState(false);

      const savedLang = localStorage.getItem(STORAGE_KEYS.lang);
      if (savedLang) setLanguageState(normalizeLocaleLanguage(savedLang));

      const savedFont = Number(localStorage.getItem(STORAGE_KEYS.fontScale));
      if (Number.isFinite(savedFont) && savedFont >= 12 && savedFont <= 20) {
        setFontScaleState(savedFont);
      }

      const savedSpeed = Number(localStorage.getItem(STORAGE_KEYS.audioSpeed));
      if (Number.isFinite(savedSpeed) && savedSpeed >= 0.8 && savedSpeed <= 1.5) {
        setAudioSpeedState(savedSpeed);
      }

      const savedAutoPlay = localStorage.getItem(STORAGE_KEYS.autoPlay);
      if (savedAutoPlay === "true") setAutoPlayAudioState(true);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const loadUserLocalState = useCallback((username: string) => {
    if (!username) return;
    const viewed = safeReadJson<Record<string, string[]>>(
      `${STORAGE_KEYS.sectionsPrefix}${username}`,
      {}
    );
    setSectionsViewedByBook(viewed);
    try {
      setUsedNativeNarration(localStorage.getItem(`${STORAGE_KEYS.nativeAudioPrefix}${username}`) === "1");
    } catch {
      setUsedNativeNarration(false);
    }
  }, []);

  const refreshProgress = useCallback(async () => {
    try {
      const res = await api.getProgress();
      const map: Record<string, BookProgressItem> = {};
      for (const item of res.items) {
        map[item.book_id] = item;
      }
      setProgressByBook(map);
    } catch {
      // Ignore if unauthenticated or offline
    }
  }, []);

  const savePreferences = useCallback(
    async (overrides?: { language?: SupportedLanguage; darkMode?: boolean }) => {
      const targetLang = overrides?.language ?? language;
      const targetDark = overrides?.darkMode ?? darkMode;
      try {
        localStorage.setItem(STORAGE_KEYS.lang, targetLang);
        localStorage.setItem(STORAGE_KEYS.theme, targetDark ? "dark" : "light");
      } catch {
        // Ignore storage errors
      }
      if (!isAuthenticated) return;
      await api.updatePreferences({
        preferred_lang: localeToDbLanguage(targetLang),
        theme_pref: targetDark ? "dark" : "light",
      });
    },
    [language, darkMode, isAuthenticated]
  );

  const setLanguage = useCallback(
    (lang: SupportedLanguage) => {
      setLanguageState(lang);
      try {
        localStorage.setItem(STORAGE_KEYS.lang, lang);
      } catch {
        // Ignore storage errors
      }
      if (isAuthenticated) {
        api
          .updatePreferences({ preferred_lang: localeToDbLanguage(lang) })
          .catch(() => {});
      }
    },
    [isAuthenticated]
  );

  const setDarkMode = useCallback(
    (v: boolean) => {
      setDarkModeState(v);
      try {
        localStorage.setItem(STORAGE_KEYS.theme, v ? "dark" : "light");
      } catch {
        // Ignore storage errors
      }
      if (isAuthenticated) {
        api
          .updatePreferences({ theme_pref: v ? "dark" : "light" })
          .catch(() => {});
      }
    },
    [isAuthenticated]
  );

  const setAudioSpeed = useCallback((s: number) => {
    setAudioSpeedState(s);
    try {
      localStorage.setItem(STORAGE_KEYS.audioSpeed, String(s));
    } catch {
      // Ignore
    }
  }, []);

  const setAutoPlayAudio = useCallback((v: boolean) => {
    setAutoPlayAudioState(v);
    try {
      localStorage.setItem(STORAGE_KEYS.autoPlay, v ? "true" : "false");
    } catch {
      // Ignore
    }
  }, []);

  const setFontScale = useCallback((n: number) => {
    setFontScaleState(n);
    try {
      localStorage.setItem(STORAGE_KEYS.fontScale, String(n));
    } catch {
      // Ignore
    }
  }, []);

  const markSectionViewed = useCallback(
    (bookId: string, sectionId: string) => {
      if (!isAuthenticated || !profile.username || !bookId || !sectionId) return;
      setSectionsViewedByBook((prev) => {
        const current = prev[bookId] || [];
        if (current.includes(sectionId)) return prev;
        const next = { ...prev, [bookId]: [...current, sectionId] };
        try {
          localStorage.setItem(
            `${STORAGE_KEYS.sectionsPrefix}${profile.username}`,
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    },
    [isAuthenticated, profile.username]
  );

  const markNarrationUsed = useCallback(
    (lang: SupportedLanguage) => {
      if (lang === "hi-IN" || lang === "ta-IN") {
        setUsedNativeNarration(true);
        if (profile.username) {
          try {
            localStorage.setItem(`${STORAGE_KEYS.nativeAudioPrefix}${profile.username}`, "1");
          } catch {
            // Ignore
          }
        }
      }
    },
    [profile.username]
  );

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network errors on logout
    }
    setIsAuthenticated(false);
    setProgressByBook({});
    window.location.href = "/login";
  };

  const hydrateAfterAuth = useCallback(
    async (meData: AuthUserResponse) => {
      setIsAuthenticated(true);
      const activeLang = normalizeLocaleLanguage(meData.preferred_lang);
      const isDark = meData.theme_pref === "dark";
      setLanguageState(activeLang);
      setDarkModeState(isDark);
      try {
        localStorage.setItem(STORAGE_KEYS.lang, activeLang);
        localStorage.setItem(STORAGE_KEYS.theme, isDark ? "dark" : "light");
      } catch {
        // Ignore
      }
      loadUserLocalState(meData.username);
      const [list, user, prog] = await Promise.all([
        api.listBooks(),
        api.createSession(meData.username, activeLang),
        api.getProgress().catch(() => ({ items: [] })),
      ]);
      setRawBooks(list);
      if (list.length > 0) {
        setSelectedBookId((prev) => prev || list[0].book_id);
      }
      setProfile(user);
      const map: Record<string, BookProgressItem> = {};
      for (const item of prog.items) {
        map[item.book_id] = item;
      }
      setProgressByBook(map);
      setOffline(false);
      setAuthChecked(true);
    },
    [loadUserLocalState]
  );

  useEffect(() => {
    (async () => {
      try {
        let meData: AuthUserResponse | null = null;
        try {
          meData = await api.getMe();
        } catch {
          meData = null;
        }

        if (meData) {
          await hydrateAfterAuth(meData);
        } else {
          const list = await api.listBooks();
          setRawBooks(list);
          if (list.length > 0) {
            setSelectedBookId((prev) => prev || list[0].book_id);
          }
          setOffline(false);
        }
      } catch {
        setOffline(true);
      } finally {
        setAuthChecked(true);
      }
    })();
  }, [hydrateAfterAuth]);

  const books: LibraryBook[] = useMemo(() => {
    return rawBooks.map((b, i) => {
      const totalSections = Math.max(1, b.sections.length);
      const viewedCount = (sectionsViewedByBook[b.book_id] || []).length;
      const bp = progressByBook[b.book_id];
      const sessions = bp?.verified_sessions ?? 0;
      const accuracy = bp?.recall_accuracy ?? 0;
      const score = bp?.book_score ?? 0;

      let status: "New" | "Reading" | "Completed" = "Reading";
      if (viewedCount === 0 && sessions === 0) {
        status = "New";
      } else if (
        (sessions >= 1 && accuracy >= 60) ||
        (viewedCount >= totalSections && sessions >= 1)
      ) {
        status = "Completed";
      }

      let progress = 0;
      if (status === "Completed") {
        progress = 100;
      } else if (status === "Reading") {
        progress = Math.min(
          95,
          Math.max(10, Math.round((viewedCount / totalSections) * 75 + (sessions > 0 ? 20 : 0)))
        );
      }

      return {
        ...b,
        progress,
        status,
        coverGradient: GRADIENTS[i % GRADIENTS.length],
        sectionsViewed: viewedCount,
        recallAccuracy: accuracy,
        verifiedSessions: sessions,
        bookScore: score,
      };
    });
  }, [rawBooks, sectionsViewedByBook, progressByBook]);

  const addBook = useCallback((book: BookRecord) => {
    setRawBooks((prev) => [book, ...prev.filter((b) => b.book_id !== book.book_id)]);
    setSelectedBookId(book.book_id);
  }, []);

  return (
    <AppContext.Provider
      value={{
        profile,
        isAuthenticated,
        authChecked,
        logout,
        hydrateAfterAuth,
        language,
        setLanguage,
        audioSpeed,
        setAudioSpeed,
        autoPlayAudio,
        setAutoPlayAudio,
        fontScale,
        setFontScale,
        darkMode,
        setDarkMode,
        savePreferences,
        books,
        addBook,
        selectedBookId,
        setSelectedBookId,
        offline,
        refreshProfile: setProfile,
        progressByBook,
        refreshProgress,
        markSectionViewed,
        usedNativeNarration,
        markNarrationUsed,
      }}
    >
      <MotionConfig reducedMotion="user">
        <LoadingEdgeGlow active={!authChecked} />
        {children}
      </MotionConfig>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
