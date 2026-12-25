from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

LanguageChoice = Literal["english", "hindi", "gujarati", "hinglish"]


class ChunkOut(BaseModel):
    id: int
    heading: str
    heading_path: str
    level: int
    content: str
    order_index: int


class NoteSummary(BaseModel):
    id: int
    slug: str
    title: str
    filename: str
    source: str
    chunk_count: int
    created_at: str


class NoteDetail(NoteSummary):
    chunks: list[ChunkOut]


class VivaStartRequest(BaseModel):
    note_id: int
    language: LanguageChoice = "english"
    chunk_id: int | None = None


class VivaTurnOut(BaseModel):
    id: int
    turn_index: int
    chunk_id: int
    heading: str
    heading_path: str
    question: str
    key_points: list[str]
    source_snippet: str
    user_transcript: str | None = None
    prism_label: str | None = None
    feedback: str | None = None
    missed_points: list[str] = Field(default_factory=list)


class VivaSessionResponse(BaseModel):
    session_id: int
    note_id: int
    note_title: str
    language: LanguageChoice
    language_label: str
    status: str
    model_used: str | None = None
    turns: list[VivaTurnOut]
    created_at: str
