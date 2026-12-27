export type SupportedLanguage = "en-IN" | "hi-IN" | "ta-IN";

export interface UserProfile {
  username: string;
  preferred_language: SupportedLanguage;
  books_read: number;
  recall_accuracy: number;
  streak_days: number;
  verified_sessions: number;
}

export interface BookSection {
  section_id: string;
  title: string;
  text: string;
  page_start: number;
  page_end: number;
}

export interface BookRecord {
  book_id: string;
  title: string;
  author: string;
  page_count: number;
  source_language: SupportedLanguage;
  sections: BookSection[];
}

export interface RecallQuestion {
  question_id: string;
  section_id: string;
  prompt: string;
  difficulty: "easy" | "medium" | "hard";
  expected_keywords: string[];
  reference_excerpt: string;
}

export interface RecallSession {
  session_id: string;
  username: string;
  book_id: string;
  target_language: SupportedLanguage;
  questions: RecallQuestion[];
}

export interface QuestionGrade {
  question_id: string;
  section_id: string;
  score: number;
  feedback: string;
  citation: string;
  prism_confidence: number;
}

export interface RecallSubmitResponse {
  session_id: string;
  username: string;
  book_id: string;
  session_accuracy: number;
  verified: boolean;
  prism_calibrated_confidence: number;
  grades: QuestionGrade[];
  updated_profile: UserProfile;
  book_score: number;
}

export interface NarrateResponse {
  book_id: string;
  section_id: string;
  target_language: SupportedLanguage;
  translated_text: string;
  audio_url?: string | null;
  audio_base64?: string | null;
  cached: boolean;
  mode: "live" | "mock";
  message?: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  score: number;
  recall_accuracy: number;
  books_read: number;
  streak_days: number;
  verified_sessions: number;
  book_id?: string | null;
  page_count?: number | null;
}

export interface LeaderboardResponse {
  scope: "book" | "overall";
  book_id?: string | null;
  book_title?: string | null;
  entries: LeaderboardEntry[];
  podium: LeaderboardEntry[];
  total_readers: number;
}

// On Vercel Services, /api/* is rewritten to the backend service on the same origin.
// Use NEXT_PUBLIC_API_BASE_URL only when running standalone local servers on different ports.
const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (typeof window === "undefined" ? process.env.BACKEND_URL || "" : "");

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  createSession: (username: string, preferred_language: SupportedLanguage) =>
    apiFetch<UserProfile>("/api/session", {
      method: "POST",
      body: JSON.stringify({ username, preferred_language }),
    }),
  listBooks: () => apiFetch<BookRecord[]>("/api/books?include_text=false"),
  getBookSection: (bookId: string, sectionId: string) =>
    apiFetch<BookSection>(`/api/books/${bookId}/sections/${sectionId}`),
  ingestBookText: (payload: {
    title: string;
    author?: string;
    page_count: number;
    source_language?: SupportedLanguage;
    content: string;
  }) =>
    apiFetch<BookRecord>("/api/books/ingest", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  ingestBookPdf: async (formData: FormData): Promise<BookRecord> => {
    const res = await fetch(`${API_BASE}/api/books/ingest/pdf`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText || `Upload failed: ${res.status}`);
    }
    return res.json() as Promise<BookRecord>;
  },
  generateRecall: (payload: {
    username: string;
    book_id: string;
    section_id?: string;
    target_language: SupportedLanguage;
    num_questions?: number;
  }) =>
    apiFetch<RecallSession>("/api/recall/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  submitRecall: (payload: {
    session_id: string;
    username: string;
    answers: { question_id: string; answer: string }[];
  }) =>
    apiFetch<RecallSubmitResponse>("/api/recall/submit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  narrate: (payload: {
    book_id: string;
    section_id: string;
    target_language: SupportedLanguage;
  }) =>
    apiFetch<NarrateResponse>("/api/narrate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getBookLeaderboard: (bookId: string) =>
    apiFetch<LeaderboardResponse>(`/api/leaderboards/book/${bookId}`),
  getOverallLeaderboard: () =>
    apiFetch<LeaderboardResponse>("/api/leaderboards/overall"),
};
