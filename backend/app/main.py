from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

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

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    init_db()
    notes.seed_sample_notes()
    yield


app = FastAPI(
    title="VivaVault API",
    version="1.0.0",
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


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled server error: %s", exc.__class__.__name__)
    return JSONResponse(
        status_code=500,
        content={"detail": "Unexpected server error. Please try again."},
    )


app.include_router(notes.router)
app.include_router(viva.router)


@app.get("/")
def root() -> dict[str, str]:
    return {
        "service": "VivaVault API",
        "status": "ok",
        "docs": "/docs",
        "health": "/api/health",
    }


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
