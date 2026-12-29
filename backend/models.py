from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


SupportedLanguage = Literal[
    "en-IN",
    "hi-IN",
    "bn-IN",
    "ta-IN",
    "te-IN",
    "kn-IN",
    "ml-IN",
    "mr-IN",
    "gu-IN",
    "pa-IN",
    "od-IN",
]

SUPPORTED_LANGUAGES = frozenset(
    {
        "en-IN",
        "hi-IN",
        "bn-IN",
        "ta-IN",
        "te-IN",
        "kn-IN",
        "ml-IN",
        "mr-IN",
        "gu-IN",
        "pa-IN",
        "od-IN",
    }
)

ALLOWED_BULBUL_SPEAKERS = frozenset(
    {
        "priya",
        "neha",
        "pooja",
        "simran",
        "kavya",
        "ishita",
        "shreya",
        "roopa",
        "amelia",
        "sophia",
        "ritu",
        "aditya",
        "rahul",
        "rohan",
        "amit",
        "dev",
        "ratan",
        "varun",
        "manan",
        "sumit",
        "kabir",
        "aayan",
        "ashutosh",
        "advait",
        "anand",
        "tarun",
        "sunny",
        "mani",
        "gokul",
        "vijay",
        "shruti",
        "suhani",
        "mohit",
        "kavitha",
        "rehan",
        "soham",
        "rupali",
        "shubh",
        "anushka",  # legacy bulbul:v2 alias mapped to priya in audio_narrator
    }
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class SessionCreateRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-zA-Z0-9_-]+$")
    preferred_language: SupportedLanguage = "en-IN"


class UserProfile(BaseModel):
    username: str
    preferred_language: SupportedLanguage = "en-IN"
    books_read: int = 0
    recall_accuracy: float = 0.0
    streak_days: int = 1
    verified_sessions: int = 0
    last_active_date: str = ""
    created_at: str = Field(default_factory=utc_now_iso)


class BookSection(BaseModel):
    section_id: str
    title: str
    text: str
    page_start: int = 1
    page_end: int = 1


class BookRecord(BaseModel):
    book_id: str
    title: str
    author: str = "Unknown"
    page_count: int = Field(..., ge=1)
    source_language: SupportedLanguage = "en-IN"
    is_public_domain: bool = True
    owner_username: Optional[str] = None
    sections: List[BookSection] = Field(default_factory=list)
    created_at: str = Field(default_factory=utc_now_iso)


class BookIngestTextRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    author: str = Field(default="Public Domain", max_length=80)
    page_count: int = Field(..., ge=1, le=2000)
    source_language: SupportedLanguage = "en-IN"
    content: str = Field(..., min_length=20, max_length=150_000)


class PreferencesUpdateRequest(BaseModel):
    preferred_lang: Optional[str] = Field(default=None, max_length=12)
    theme_pref: Optional[Literal["light", "dark"]] = None


class BookProgressItem(BaseModel):
    book_id: str
    recall_accuracy: float = 0.0
    verified_sessions: int = 0
    book_score: float = 0.0


class ProgressResponse(BaseModel):
    items: List[BookProgressItem] = Field(default_factory=list)


class RecallGenerateRequest(BaseModel):
    username: Optional[str] = None
    book_id: str
    section_id: Optional[str] = None
    target_language: SupportedLanguage = "en-IN"
    num_questions: int = Field(default=3, ge=1, le=5)
    difficulty: Literal["easy", "medium", "hard"] = "medium"


class RecallQuestion(BaseModel):
    question_id: str
    section_id: str
    prompt: str
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    expected_keywords: List[str] = Field(default_factory=list)
    reference_excerpt: str = ""


class RecallSession(BaseModel):
    session_id: str
    username: str
    book_id: str
    target_language: SupportedLanguage = "en-IN"
    questions: List[RecallQuestion]
    prism_confidence: float = 0.85
    created_at: str = Field(default_factory=utc_now_iso)
    submitted: bool = False


class RecallAnswerItem(BaseModel):
    question_id: str
    answer: str = Field(..., min_length=1, max_length=2000)


class RecallSubmitRequest(BaseModel):
    session_id: str
    username: Optional[str] = None
    answers: List[RecallAnswerItem]


class QuestionGrade(BaseModel):
    question_id: str
    section_id: str
    score: float = Field(..., ge=0.0, le=1.0)
    feedback: str
    citation: str
    prism_confidence: float = Field(..., ge=0.0, le=1.0)


class RecallSubmitResponse(BaseModel):
    session_id: str
    username: str
    book_id: str
    session_accuracy: float
    verified: bool
    prism_calibrated_confidence: float
    grades: List[QuestionGrade]
    updated_profile: UserProfile
    book_score: float


class NarrateRequest(BaseModel):
    book_id: str
    section_id: str
    target_language: SupportedLanguage = "en-IN"
    speaker: str = "priya"

    @field_validator("speaker")
    @classmethod
    def validate_speaker(cls, value: str) -> str:
        cleaned = (value or "").strip().lower()
        if not cleaned:
            return "priya"
        if cleaned not in ALLOWED_BULBUL_SPEAKERS:
            raise ValueError(f"Unsupported speaker '{value}'.")
        return cleaned


class NarrateResponse(BaseModel):
    book_id: str
    section_id: str
    target_language: SupportedLanguage
    translated_text: str
    audio_url: Optional[str] = None
    audio_base64: Optional[str] = None
    cached: bool = False
    mode: Literal["live", "mock"] = "mock"
    message: Optional[str] = None


class LeaderboardEntry(BaseModel):
    rank: int
    username: str
    score: float
    recall_accuracy: float
    books_read: int
    streak_days: int
    verified_sessions: int
    book_id: Optional[str] = None
    page_count: Optional[int] = None


class LeaderboardResponse(BaseModel):
    scope: Literal["book", "overall"]
    book_id: Optional[str] = None
    book_title: Optional[str] = None
    entries: List[LeaderboardEntry]
    podium: List[LeaderboardEntry]
    total_readers: int


class WordDefineRequest(BaseModel):
    word: str = Field(..., min_length=1, max_length=80)
    context: str = Field("", max_length=600)
    target_language: SupportedLanguage = "en-IN"


class WordDefineResponse(BaseModel):
    word: str
    part_of_speech: Optional[str] = None
    meaning: str
    translated_meaning: Optional[str] = None
    example: Optional[str] = None
    synonyms: List[str] = Field(default_factory=list)
    target_language: SupportedLanguage = "en-IN"
    source: str = "sarvam-105b"
    found: bool = True
