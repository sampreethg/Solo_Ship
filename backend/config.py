from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    sarvam_api_key: str = os.getenv("SARVAM_API_KEY", "").strip()
    sarvam_api_base_url: str = os.getenv("SARVAM_API_BASE_URL", "https://api.sarvam.ai").rstrip("/")
    sarvam_llm_model: str = os.getenv("SARVAM_LLM_MODEL", "sarvam-105b")
    sarvam_prism_model: str = os.getenv("SARVAM_PRISM_MODEL", "sarvam-prism")
    sarvam_tts_model: str = os.getenv("SARVAM_TTS_MODEL", "bulbul:v2")
    _default_audio_dir = "/tmp/audio_cache" if os.getenv("VERCEL") else str(BASE_DIR.parent / "audio_cache")
    audio_cache_dir: Path = Path(os.getenv("AUDIO_CACHE_DIR", _default_audio_dir))
    allowed_origins: list[str] = [
        origin.strip()
        for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
        if origin.strip()
    ]

    @property
    def has_sarvam_key(self) -> bool:
        return bool(self.sarvam_api_key)


settings = Settings()
try:
    settings.audio_cache_dir.mkdir(parents=True, exist_ok=True)
except OSError:
    pass
