from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.models import VivaSessionResponse, VivaStartRequest
from app.services.sarvam_client import SarvamConfigurationError, SarvamServiceError
from app.services.viva_engine import NotFoundError, get_viva_session, start_viva_session

router = APIRouter(prefix="/api/viva", tags=["viva"])


@router.post("/start", response_model=VivaSessionResponse, status_code=201)
async def start_viva(payload: VivaStartRequest) -> VivaSessionResponse:
    try:
        return await start_viva_session(
            note_id=payload.note_id,
            language=payload.language,
            chunk_id=payload.chunk_id,
        )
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
