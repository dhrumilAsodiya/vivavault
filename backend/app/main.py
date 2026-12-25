from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import (
    CORS_ORIGINS,
    DECISIONS_MODEL,
    LLM_MODEL,
    SARVAM_API_KEY,
    STT_MODEL,
    TTS_MODEL,
)
from app.db import init_db
from app.routers import notes, viva


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    notes.seed_sample_notes()
    yield


app = FastAPI(
    title="VivaVault API",
    version="0.1.0",
    description="Voice-First Markdown Study Viva Coach powered by Sarvam AI.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(notes.router)
app.include_router(viva.router)


@app.get("/api/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "sarvam_key_configured": bool(
            SARVAM_API_KEY and SARVAM_API_KEY != "<PASTE THE KEY HERE>"
        ),
        "models": {
            "stt": STT_MODEL,
            "decisions": DECISIONS_MODEL,
            "llm": LLM_MODEL,
            "tts": TTS_MODEL,
        },
    }
