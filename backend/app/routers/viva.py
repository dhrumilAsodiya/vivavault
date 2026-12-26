from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile

from app.config import MAX_AUDIO_BYTES
from app.models import (
    VivaAnswerResponse,
    VivaSessionResponse,
    VivaStartRequest,
    VivaSummaryResponse,
)
from app.rate_limit import enforce_sarvam_rate_limit
from app.services.sarvam_client import SarvamConfigurationError, SarvamServiceError
from app.services.viva_engine import (
    BadInputError,
    NotFoundError,
    complete_viva_session,
    get_viva_session,
    get_viva_summary,
    retry_weak_spots_session,
    start_viva_session,
    submit_viva_answer,
)

router = APIRouter(prefix="/api/viva", tags=["viva"])


@router.post(
    "/start",
    response_model=VivaSessionResponse,
    status_code=201,
    dependencies=[Depends(enforce_sarvam_rate_limit)],
)
async def start_viva(payload: VivaStartRequest) -> VivaSessionResponse:
    try:
        return await start_viva_session(
            note_id=payload.note_id,
            language=payload.language,
            chunk_id=payload.chunk_id,
            target_questions=payload.target_questions,
            duration_seconds=payload.duration_seconds,
        )
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except SarvamConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SarvamServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/answer",
    response_model=VivaAnswerResponse,
    dependencies=[Depends(enforce_sarvam_rate_limit)],
)
async def answer_viva(
    session_id: int = Form(...),
    text_answer: str | None = Form(None),
    audio: UploadFile | None = File(None),
) -> VivaAnswerResponse:
    audio_bytes: bytes | None = None
    audio_filename = "answer.webm"

    if audio is not None:
        audio_filename = Path(audio.filename or "answer.webm").name
        raw = await audio.read()
        if raw:
            if len(raw) > MAX_AUDIO_BYTES:
                raise HTTPException(
                    status_code=400,
                    detail="Audio recording is too large. Keep answers under 30 seconds.",
                )
            audio_bytes = raw

    try:
        return await submit_viva_answer(
            session_id=session_id,
            audio_bytes=audio_bytes,
            audio_filename=audio_filename,
            text_answer=text_answer,
        )
    except BadInputError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except SarvamConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SarvamServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


# IMPORTANT: Register /summary before /{session_id} so FastAPI doesn't coerce "summary" as int.
@router.get("/summary", response_model=VivaSummaryResponse)
def fetch_viva_summary(session_id: int = Query(..., gt=0)) -> VivaSummaryResponse:
    try:
        return get_viva_summary(session_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{session_id}/complete", response_model=VivaSummaryResponse)
def finish_viva_session(session_id: int) -> VivaSummaryResponse:
    try:
        return complete_viva_session(session_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post(
    "/{session_id}/retry-weak",
    response_model=VivaSessionResponse,
    status_code=201,
    dependencies=[Depends(enforce_sarvam_rate_limit)],
)
async def retry_weak_spots(session_id: int) -> VivaSessionResponse:
    try:
        return await retry_weak_spots_session(session_id)
    except BadInputError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except SarvamConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except SarvamServiceError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{session_id}", response_model=VivaSessionResponse)
def fetch_viva_session(session_id: int) -> VivaSessionResponse:
    try:
        return get_viva_session(session_id)
    except NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
