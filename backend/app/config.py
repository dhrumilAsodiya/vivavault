from __future__ import annotations

import os
from pathlib import Path
from typing import Final

from dotenv import load_dotenv

BACKEND_DIR: Final[Path] = Path(__file__).resolve().parent.parent
PROJECT_ROOT: Final[Path] = BACKEND_DIR.parent
SAMPLE_NOTES_DIR: Final[Path] = PROJECT_ROOT / "sample_notes"

# Prefer backend/.env when present, otherwise fall back to project-root .env.
for env_candidate in (BACKEND_DIR / ".env", PROJECT_ROOT / ".env"):
    if env_candidate.is_file():
        load_dotenv(env_candidate, override=False)
        break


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
    origin.strip()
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

# "Hinglish" is a UI choice, not a BCP-47 language code.
LANGUAGE_CONFIG: Final[dict[str, dict[str, str]]] = {
    "english": {
        "label": "English",
        "stt_language_code": "en-IN",
        "tts_language_code": "en-IN",
        "prompt_instruction": "Ask the question in clear, natural English.",
    },
    "hindi": {
        "label": "Hindi",
        "stt_language_code": "hi-IN",
        "tts_language_code": "hi-IN",
        "prompt_instruction": "Ask the question in natural Hindi (Devanagari script), keeping standard technical terms in English if students normally use them.",
    },
    "gujarati": {
        "label": "Gujarati",
        "stt_language_code": "gu-IN",
        "tts_language_code": "gu-IN",
        "prompt_instruction": "Ask the question in natural Gujarati script, keeping standard technical terms in English if students normally use them.",
    },
    "hinglish": {
        "label": "Hinglish",
        "stt_language_code": "hi-IN",
        "tts_language_code": "hi-IN",
        "prompt_instruction": "Ask the question in natural conversational Hinglish (mix of everyday Hindi in Roman script and English technical terms, like an Indian engineering professor).",
    },
}
