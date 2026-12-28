"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { api, BookRecord, SupportedLanguage, UserProfile } from "@/lib/api";

export interface LibraryBook extends BookRecord {
  progress: number; // 0-100
  status: "Reading" | "Completed" | "New";
  coverGradient: string;
}

const FALLBACK_BOOKS: LibraryBook[] = [
  {
    book_id: "little-prince",
    title: "The Little Prince",
    author: "Antoine de Saint-Exupéry",
    page_count: 12,
    source_language: "en-IN",
    progress: 42,
    status: "Reading",
    coverGradient: "from-amber-300 via-orange-300 to-[#352972]",
    sections: [
      {
        section_id: "lp-1",
        title: "Chapter 1",
        page_start: 1,
        page_end: 1,
        text: "Once when I was six years old I saw a magnificent picture in a book, called True Stories from Nature, about the primeval forest. It was a picture of a boa constrictor in the act of swallowing an animal. Grown-ups never understand anything by themselves, and it is tiresome for children to be always and forever explaining things to them.",
      },
      {
        section_id: "lp-2",
        title: "Chapter 2",
        page_start: 2,
        page_end: 2,
        text: "So I lived my life alone, without anyone that I could really talk to, until I had an accident with my plane in the Desert of Sahara, six years ago. Something was broken in my engine. It was a question of life or death for me.",
      },
    ],
  },
  {
    book_id: "meditations",
    title: "Meditations",
    author: "Marcus Aurelius",
    page_count: 254,
    source_language: "en-IN",
    progress: 100,
    status: "Completed",
    coverGradient: "from-indigo-500 via-[#352972] to-[#1E1645]",
    sections: [
      {
        section_id: "med-1",
        title: "Book II — Morning Preparation",
        page_start: 1,
        page_end: 14,
        text: "Begin each morning by telling thyself: I shall meet with the busybody, the ungrateful, arrogant, deceitful, envious, unsocial. We are made for cooperation, like feet, like hands, like eyelids.",
      },
    ],
  },
  {
    book_id: "thirukkural",
    title: "Thirukkural",
    author: "Thiruvalluvar",
    page_count: 133,
    source_language: "en-IN",
    progress: 68,
    status: "Reading",
    coverGradient: "from-emerald-400 via-teal-600 to-[#1E1645]",
    sections: [
      {
        section_id: "tk-1",
        title: "Chapter 40 — Learning",
        page_start: 1,
        page_end: 10,
        text: "Learn thoroughly all that should be learned; and after learning, live accordingly. Letters and numbers are the two eyes of living beings.",
      },
    ],
  },
  {
    book_id: "art-of-war",
    title: "The Art of War",
    author: "Sun Tzu",
    page_count: 112,
    source_language: "en-IN",
    progress: 100,
    status: "Completed",
    coverGradient: "from-rose-400 via-purple-600 to-[#251C54]",
    sections: [
      {
        section_id: "aow-1",
        title: "Chapter III — Stratagem",
        page_start: 1,
        page_end: 18,
        text: "Supreme excellence consists in breaking the enemy's resistance without fighting. If you know the enemy and know yourself, you need not fear the result of a hundred battles.",
      },
    ],
  },
];

const GRADIENTS = [
  "from-amber-300 via-orange-300 to-[#352972]",
  "from-indigo-500 via-[#352972] to-[#1E1645]",
  "from-emerald-400 via-teal-600 to-[#1E1645]",
  "from-rose-400 via-purple-600 to-[#251C54]",
];

interface AppContextValue {
  profile: UserProfile;
  isAuthenticated: boolean;
  authChecked: boolean;
  logout: () => Promise<void>;
  updateUsername: (username: string) => Promise<void>;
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
  books: LibraryBook[];
  addBook: (book: BookRecord) => void;
  selectedBookId: string;
  setSelectedBookId: (id: string) => void;
  offline: boolean;
  refreshProfile: (u: UserProfile) => void;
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
  const [language, setLanguage] = useState<SupportedLanguage>("en-IN");
  const [audioSpeed, setAudioSpeed] = useState(1.0);
  const [autoPlayAudio, setAutoPlayAudio] = useState(false);
  const [fontScale, setFontScale] = useState(15);
  const [darkMode, setDarkModeState] = useState(false);

  const setDarkMode = (v: boolean) => {
    setDarkModeState(v);
    try {
      localStorage.setItem("shelfmind_theme", v ? "dark" : "light");
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    try {
      if (localStorage.getItem("shelfmind_theme") === "dark") {
        setDarkModeState(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [selectedBookId, setSelectedBookId] = useState("");
  const [offline, setOffline] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);

  const logout = async () => {
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "";
      await fetch(`${apiBase}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Ignore network errors on logout
    }
    setIsAuthenticated(false);
    window.location.href = "/login";
  };

  useEffect(() => {
    (async () => {
      try {
        const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "";
        const meRes = await fetch(`${apiBase}/api/auth/me`, { credentials: "include" });
        let activeUsername = "";
        let activeLang: SupportedLanguage = "en-IN";
        if (meRes.ok) {
          const meData = await meRes.json();
          setIsAuthenticated(true);
          activeUsername = meData.username || "";
          if (meData.preferred_lang === "ta") activeLang = "ta-IN";
          else if (meData.preferred_lang === "hi") activeLang = "hi-IN";
          else activeLang = "en-IN";
          setLanguage(activeLang);
        }
        const [list, user] = await Promise.all([
          api.listBooks(),
          activeUsername ? api.createSession(activeUsername, activeLang) : Promise.resolve(null),
        ]);
        if (list.length > 0) {
          const mapped: LibraryBook[] = list.map((b, i) => ({
            ...b,
            progress: 0,
            status: "New",
            coverGradient: GRADIENTS[i % GRADIENTS.length],
          }));
          setBooks(mapped);
          setSelectedBookId(mapped[0].book_id);
        }
        if (user) {
          setProfile(user);
        }
        setOffline(false);
      } catch {
        setOffline(true);
      } finally {
        setAuthChecked(true);
      }
    })();
  }, []);

  const updateUsername = async (username: string) => {
    const cleaned = username.trim();
    if (!/^[a-zA-Z0-9_-]{2,32}$/.test(cleaned)) return;
    try {
      const u = await api.createSession(cleaned, language);
      setProfile(u);
      setOffline(false);
    } catch {
      setProfile((prev) => ({ ...prev, username: cleaned }));
      setOffline(true);
    }
  };

  const addBook = (book: BookRecord) => {
    const mapped: LibraryBook = {
      ...book,
      progress: 0,
      status: "New",
      coverGradient: GRADIENTS[Math.floor(Math.random() * GRADIENTS.length)],
    };
    setBooks((prev) => [mapped, ...prev]);
    setSelectedBookId(book.book_id);
  };

  return (
    <AppContext.Provider
      value={{
        profile,
        isAuthenticated,
        authChecked,
        logout,
        updateUsername,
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
        books,
        addBook,
        selectedBookId,
        setSelectedBookId,
        offline,
        refreshProfile: setProfile,
      }}
    >
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
