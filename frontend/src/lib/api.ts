export type SupportedLanguage =
  | "en-IN"
  | "hi-IN"
  | "bn-IN"
  | "ta-IN"
  | "te-IN"
  | "kn-IN"
  | "ml-IN"
  | "mr-IN"
  | "gu-IN"
  | "pa-IN"
  | "od-IN";

export type DbLanguageCode =
  | "en"
  | "hi"
  | "bn"
  | "ta"
  | "te"
  | "kn"
  | "ml"
  | "mr"
  | "gu"
  | "pa"
  | "od";

export interface SarvamLanguageOption {
  code: SupportedLanguage;
  dbCode: DbLanguageCode;
  label: string;
}

export const SARVAM_LANGUAGES: SarvamLanguageOption[] = [
  { code: "en-IN", dbCode: "en", label: "English" },
  { code: "hi-IN", dbCode: "hi", label: "Hindi" },
  { code: "bn-IN", dbCode: "bn", label: "Bengali" },
  { code: "ta-IN", dbCode: "ta", label: "Tamil" },
  { code: "te-IN", dbCode: "te", label: "Telugu" },
  { code: "kn-IN", dbCode: "kn", label: "Kannada" },
  { code: "ml-IN", dbCode: "ml", label: "Malayalam" },
  { code: "mr-IN", dbCode: "mr", label: "Marathi" },
  { code: "gu-IN", dbCode: "gu", label: "Gujarati" },
  { code: "pa-IN", dbCode: "pa", label: "Punjabi" },
  { code: "od-IN", dbCode: "od", label: "Odia" },
];
export type RecallDifficulty = "easy" | "medium" | "hard";

export interface UserProfile {
  username: string;
  preferred_language: SupportedLanguage;
  books_read: number;
  recall_accuracy: number;
  streak_days: number;
  verified_sessions: number;
}

export interface AuthUserResponse {
  id: string;
  username: string;
  preferred_lang: string;
  theme_pref: "light" | "dark";
  streak_days: number;
  best_streak_days: number;
  recovery_code?: string | null;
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

export interface BookProgressItem {
  book_id: string;
  recall_accuracy: number;
  verified_sessions: number;
  book_score: number;
}

export interface ProgressResponse {
  items: BookProgressItem[];
}

export interface RecallQuestion {
  question_id: string;
  section_id: string;
  prompt: string;
  difficulty: RecallDifficulty;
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

export interface WordDefineResult {
  word: string;
  part_of_speech?: string | null;
  meaning: string;
  translated_meaning?: string | null;
  example?: string | null;
  synonyms: string[];
  target_language: SupportedLanguage;
  source: string;
  found: boolean;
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

export interface VoiceTranscribeResult {
  original_transcript: string;
  english_text: string;
  detected_language: string;
  stt_model: string;
  translation_model: string;
  mode: string;
  message?: string;
}

export interface RoomSummary {
  id: string;
  name: string;
  invite_code: string;
  book_id?: string | null;
  role: string;
  status: string;
  pending_count: number;
  member_count: number;
}

export interface RoomMember {
  user_id: string;
  username: string;
  role: string;
  status: string;
  requested_at: string;
}

export interface InvitePreview {
  name: string;
  invite_code: string;
  book_id?: string | null;
  owner_username: string;
  member_count: number;
}

export interface RoomLeaderboardEntry {
  rank: number;
  username: string;
  score: number;
  recall_accuracy: number;
  books_read?: number;
  streak_days: number;
  verified_sessions: number;
}

export interface RoomLeaderboardResponse {
  room_id: string;
  room_name: string;
  book_id?: string | null;
  entries: RoomLeaderboardEntry[];
  podium: RoomLeaderboardEntry[];
  total_members: number;
}

const _LANG_LOOKUP = new Map<string, SupportedLanguage>(
  SARVAM_LANGUAGES.flatMap((l) => [
    [l.code.toLowerCase(), l.code],
    [l.dbCode.toLowerCase(), l.code],
  ])
);

const _LOCALE_TO_DB = new Map<SupportedLanguage, DbLanguageCode>(
  SARVAM_LANGUAGES.map((l) => [l.code, l.dbCode])
);

export function normalizeLocaleLanguage(raw?: string | null): SupportedLanguage {
  const cleaned = (raw || "").trim().toLowerCase();
  return _LANG_LOOKUP.get(cleaned) || "en-IN";
}

export function localeToDbLanguage(locale: SupportedLanguage): DbLanguageCode {
  return _LOCALE_TO_DB.get(locale) || "en";
}

// On Vercel Services, /api/* is rewritten to the backend service on the same origin.
// Use NEXT_PUBLIC_API_BASE_URL only when running standalone local servers on different ports.
const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (typeof window === "undefined" ? process.env.BACKEND_URL || "" : "");

async function parseErrorDetail(res: Response, fallback: string): Promise<string> {
  const errText = await res.text().catch(() => "");
  if (errText) {
    try {
      const parsed = JSON.parse(errText);
      if (typeof parsed?.detail === "string" && parsed.detail.trim()) {
        return parsed.detail;
      }
      if (Array.isArray(parsed?.detail) && parsed.detail.length > 0) {
        const first = parsed.detail[0];
        if (typeof first?.msg === "string" && first.msg.trim()) {
          return first.msg;
        }
      }
    } catch {
      // Non-JSON response body
    }
    if (errText.length < 240) return errText;
  }
  return `${fallback} (HTTP ${res.status})`;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, "Request failed"));
  }
  return res.json() as Promise<T>;
}

const _sectionCache = new Map<string, BookSection>();
const _wordMeaningCache = new Map<string, WordDefineResult>();
let _booksListCache: { data: BookRecord[]; ts: number } | null = null;
const _BOOKS_CACHE_TTL_MS = 60_000;

export const api = {
  getMe: () => apiFetch<AuthUserResponse>("/api/auth/me"),
  login: (payload: { username: string; password: string }) =>
    apiFetch<AuthUserResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  demoLogin: () =>
    apiFetch<AuthUserResponse>("/api/auth/demo", {
      method: "POST",
    }),
  register: (payload: { username: string; password: string; preferred_lang: string }) =>
    apiFetch<AuthUserResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resetPassword: (payload: {
    username: string;
    recovery_code: string;
    new_password: string;
  }) =>
    apiFetch<AuthUserResponse>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () => {
    _booksListCache = null;
    _sectionCache.clear();
    _wordMeaningCache.clear();
    return apiFetch<{ status: string }>("/api/auth/logout", {
      method: "POST",
    });
  },
  updatePreferences: (payload: {
    preferred_lang?: string;
    theme_pref?: "light" | "dark";
  }) =>
    apiFetch<AuthUserResponse>("/api/auth/preferences", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  createSession: (username: string, preferred_language: SupportedLanguage) =>
    apiFetch<UserProfile>("/api/session", {
      method: "POST",
      body: JSON.stringify({ username, preferred_language }),
    }),
  listBooks: async () => {
    const now = Date.now();
    if (_booksListCache && now - _booksListCache.ts < _BOOKS_CACHE_TTL_MS) {
      return _booksListCache.data;
    }
    const data = await apiFetch<BookRecord[]>("/api/books?include_text=false");
    _booksListCache = { data, ts: now };
    return data;
  },
  getBookSection: async (bookId: string, sectionId: string) => {
    const key = `${bookId}:${sectionId}`;
    const cached = _sectionCache.get(key);
    if (cached) return cached;
    const data = await apiFetch<BookSection>(
      `/api/books/${encodeURIComponent(bookId)}/sections/${encodeURIComponent(sectionId)}`
    );
    _sectionCache.set(key, data);
    return data;
  },
  clearClientCaches: () => {
    _booksListCache = null;
    _sectionCache.clear();
    _wordMeaningCache.clear();
  },
  getProgress: () => apiFetch<ProgressResponse>("/api/progress"),
  ingestBookText: async (payload: {
    title: string;
    author?: string;
    page_count: number;
    source_language?: SupportedLanguage;
    content: string;
  }) => {
    const created = await apiFetch<BookRecord>("/api/books/ingest", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    _booksListCache = null;
    return created;
  },
  ingestBookPdf: async (formData: FormData): Promise<BookRecord> => {
    const res = await fetch(`${API_BASE}/api/books/ingest/pdf`, {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    if (!res.ok) {
      throw new Error(await parseErrorDetail(res, "Upload failed"));
    }
    _booksListCache = null;
    return res.json() as Promise<BookRecord>;
  },
  generateRecall: (payload: {
    username?: string;
    book_id: string;
    section_id?: string;
    target_language: SupportedLanguage;
    num_questions?: number;
    difficulty?: RecallDifficulty;
  }) =>
    apiFetch<RecallSession>("/api/recall/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  submitRecall: (payload: {
    session_id: string;
    username?: string;
    answers: { question_id: string; answer: string }[];
  }) =>
    apiFetch<RecallSubmitResponse>("/api/recall/submit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  transcribeRecall: async (
    blob: Blob,
    languageCode: string = "unknown"
  ): Promise<VoiceTranscribeResult> => {
    const fd = new FormData();
    fd.append("file", blob, "recall.webm");
    fd.append("language_code", languageCode);
    const res = await fetch(`${API_BASE}/api/recall/transcribe`, {
      method: "POST",
      credentials: "include",
      body: fd,
    });
    if (!res.ok) {
      throw new Error(await parseErrorDetail(res, "Transcription failed"));
    }
    return res.json() as Promise<VoiceTranscribeResult>;
  },
  narrate: (payload: {
    book_id: string;
    section_id: string;
    target_language: SupportedLanguage;
  }) =>
    apiFetch<NarrateResponse>("/api/narrate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  defineWord: async (payload: {
    word: string;
    context?: string;
    target_language?: SupportedLanguage;
  }): Promise<WordDefineResult> => {
    const key = `${payload.word.trim().toLowerCase()}:${payload.target_language || "en-IN"}`;
    const cached = _wordMeaningCache.get(key);
    if (cached) return cached;
    const data = await apiFetch<WordDefineResult>("/api/dictionary/define", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (data.found) {
      _wordMeaningCache.set(key, data);
    }
    return data;
  },
  getBookLeaderboard: (bookId: string) =>
    apiFetch<LeaderboardResponse>(`/api/leaderboards/book/${encodeURIComponent(bookId)}`),
  getOverallLeaderboard: () =>
    apiFetch<LeaderboardResponse>("/api/leaderboards/overall"),

  listRooms: () => apiFetch<RoomSummary[]>("/api/rooms"),
  createRoom: (payload: { name: string; book_id?: string | null }) =>
    apiFetch<RoomSummary>("/api/rooms", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  previewInvite: (inviteCode: string) =>
    apiFetch<InvitePreview>(`/api/rooms/invite/${encodeURIComponent(inviteCode)}`),
  requestJoinRoom: (inviteCode: string) =>
    apiFetch<{ status: string; room_name: string }>(
      `/api/rooms/invite/${encodeURIComponent(inviteCode)}/request`,
      { method: "POST" }
    ),
  listRoomMembers: (roomId: string) =>
    apiFetch<RoomMember[]>(`/api/rooms/${encodeURIComponent(roomId)}/members`),
  respondRoomMember: (roomId: string, userId: string, action: "accept" | "reject") =>
    apiFetch<{ status: string; user_id: string }>(
      `/api/rooms/${encodeURIComponent(roomId)}/members/${encodeURIComponent(userId)}/respond`,
      {
        method: "POST",
        body: JSON.stringify({ action }),
      }
    ),
  getRoomLeaderboard: (roomId: string) =>
    apiFetch<RoomLeaderboardResponse>(`/api/rooms/${encodeURIComponent(roomId)}/leaderboard`),
};
