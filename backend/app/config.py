from __future__ import annotations

import os
from pathlib import Path
from typing import Final

from dotenv import load_dotenv

BACKEND_DIR: Final[Path] = Path(__file__).resolve().parent.parent
PROJECT_ROOT: Final[Path] = BACKEND_DIR.parent
SAMPLE_NOTES_DIR: Final[Path] = PROJECT_ROOT / "sample_notes"

# Load environment variables strictly from backend/.env.
load_dotenv(BACKEND_DIR / ".env", override=False)


def _resolve_db_path(database_url: str) -> Path:
    prefix = "sqlite:///"
    if not database_url.startswith(prefix):
        return BACKEND_DIR / "vivavault.db"
    raw_path = database_url[len(prefix) :]
    candidate = Path(raw_path)
    if candidate.is_absolute():
        return candidate
    return (BACKEND_DIR / candidate).resolve()


SARVAM_API_KEY: str = os.environ.get("SARVAM_API_KEY", "").strip()
DATABASE_URL: str = os.environ.get("DATABASE_URL", "sqlite:///./vivavault.db").strip()
DB_PATH: Path = _resolve_db_path(DATABASE_URL)

CORS_ORIGINS: list[str] = [
    origin.strip().rstrip("/")
    for origin in os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
]

# Sarvam model choices (see AGENTS.md Section 8)
STT_MODEL: Final[str] = "saaras:v4"
STT_MODE: Final[str] = "codemix"
LLM_MODEL: Final[str] = "sarvam-105b-conversations"
LLM_FALLBACK_MODEL: Final[str] = "sarvam-105b"
DECISIONS_MODEL: Final[str] = "sarvam-prism"
TTS_MODEL: Final[str] = "bulbul:v4-flash"
TTS_FALLBACK_MODEL: Final[str] = "bulbul:v3"
SARVAM_TIMEOUT_SECONDS: Final[float] = 30.0
TTS_MAX_CHARS: Final[int] = 2400
MAX_AUDIO_SECONDS: Final[int] = 30
MAX_AUDIO_BYTES: Final[int] = 10 * 1024 * 1024

# Basic rate limits for Sarvam-credit endpoints (0 disables a specific cap).
RATE_LIMIT_PER_MINUTE: Final[int] = int(os.environ.get("RATE_LIMIT_PER_MINUTE", "12"))
RATE_LIMIT_PER_DAY: Final[int] = int(os.environ.get("RATE_LIMIT_PER_DAY", "60"))
RATE_LIMIT_GLOBAL_PER_DAY: Final[int] = int(os.environ.get("RATE_LIMIT_GLOBAL_PER_DAY", "300"))

# Default Bulbul speakers per language code (verified via docs.sarvam.ai;
# test with backend/test_voice_phase2.py and adjust Gujarati/others if desired).
TTS_SPEAKERS_V4: Final[dict[str, str]] = {
    "en-IN": "simran_en_customer",
    "hi-IN": "kavya_hi_conversational",
    "gu-IN": "shubh_enhi_ads",
}
TTS_SPEAKERS_V3: Final[dict[str, str]] = {
    "en-IN": "simran",
    "hi-IN": "kavya",
    "gu-IN": "ratan",
}

# "Hinglish" is a UI choice, not a BCP-47 language code.
LANGUAGE_CONFIG: Final[dict[str, dict[str, str]]] = {
    "english": {
        "label": "English",
        "stt_language_code": "en-IN",
        "tts_language_code": "en-IN",
        "prompt_instruction": "Respond in clear, natural English.",
    },
    "hindi": {
        "label": "Hindi",
        "stt_language_code": "hi-IN",
        "tts_language_code": "hi-IN",
        "prompt_instruction": "Respond in natural Hindi (Devanagari script), keeping standard technical terms in English if students normally use them.",
    },
    "gujarati": {
        "label": "Gujarati",
        "stt_language_code": "gu-IN",
        "tts_language_code": "gu-IN",
        "prompt_instruction": "Respond in natural Gujarati script, keeping standard technical terms in English if students normally use them.",
    },
    "hinglish": {
        "label": "Hinglish",
        "stt_language_code": "hi-IN",
        "tts_language_code": "hi-IN",
        "prompt_instruction": "Respond in natural conversational Hinglish (mix of everyday Hindi in Roman script and English technical terms, like an Indian engineering professor).",
    },
}
