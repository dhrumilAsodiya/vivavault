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
    target_questions: int = Field(default=5, ge=3, le=5)
    duration_seconds: int = Field(default=300, ge=60, le=900)


class PrismScoreOut(BaseModel):
    label: str
    confidence: float
    probabilities: dict[str, float]
    model_used: str = "sarvam-prism"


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
    prism_scores: PrismScoreOut | None = None
    feedback: str | None = None
    missed_points: list[str] = Field(default_factory=list)


class VivaSessionResponse(BaseModel):
    session_id: int
    note_id: int
    note_title: str
    language: LanguageChoice
    language_label: str
    status: str
    target_questions: int = 5
    duration_seconds: int = 300
    elapsed_seconds: int = 0
    remaining_seconds: int = 300
    source_session_id: int | None = None
    completed_at: str | None = None
    model_used: str | None = None
    turns: list[VivaTurnOut]
    created_at: str


class VivaAnswerResponse(BaseModel):
    session: VivaSessionResponse
    answered_turn: VivaTurnOut
    next_turn: VivaTurnOut | None = None
    session_completed: bool = False
    input_mode: Literal["audio", "text"]
    detected_language: str | None = None
    prism_error: str | None = None
    audio_base64: str | None = None
    audio_mime_type: str = "audio/wav"
    tts_model_used: str | None = None
    tts_speaker_used: str | None = None
    tts_error: str | None = None


class VivaSummaryCounts(BaseModel):
    complete: int = 0
    partial: int = 0
    missed: int = 0
    unscored: int = 0


class VivaSummaryResponse(BaseModel):
    session_id: int
    note_id: int
    note_title: str
    language: LanguageChoice
    language_label: str
    status: str
    target_questions: int
    answered_count: int
    duration_seconds: int
    duration_used_seconds: int
    mastery_score: float
    counts: VivaSummaryCounts
    strengths: list[VivaTurnOut]
    weak_spots: list[VivaTurnOut]
    weak_chunk_ids: list[int]
    turns: list[VivaTurnOut]
    source_session_id: int | None = None
    created_at: str
    completed_at: str | None = None
