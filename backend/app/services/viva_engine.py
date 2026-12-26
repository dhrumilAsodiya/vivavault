from __future__ import annotations

import json
import random

from app.config import LANGUAGE_CONFIG
from app.db import db_session, parse_json_list
from app.models import (
    LanguageChoice,
    PrismScoreOut,
    VivaAnswerResponse,
    VivaSessionResponse,
    VivaTurnOut,
)
from app.services.sarvam_client import (
    generate_viva_question,
    generate_viva_response,
    score_explanation,
    synthesize_speech,
    transcribe_audio,
)


def _parse_prism_scores(
    prism_label: str | None,
    raw_json: str | None,
) -> PrismScoreOut | None:
    if not prism_label or not raw_json:
        return None
    try:
        data = json.loads(raw_json)
    except json.JSONDecodeError:
        return None
    if not isinstance(data, dict):
        return None
    raw_probs = data.get("probabilities")
    if not isinstance(raw_probs, dict):
        return None
    probabilities = {
        str(key): float(value)
        for key, value in raw_probs.items()
        if isinstance(value, (int, float))
    }
    raw_confidence = data.get("confidence", 0.0)
    confidence = float(raw_confidence) if isinstance(raw_confidence, (int, float)) else 0.0
    model_used = str(data.get("model", "sarvam-prism"))
    return PrismScoreOut(
        label=prism_label,
        confidence=confidence,
        probabilities=probabilities,
        model_used=model_used,
    )


class NotFoundError(LookupError):
    """Raised when a requested note, chunk, or session does not exist."""


class BadInputError(ValueError):
    """Raised when an answer request is missing both audio and text."""


def _pick_chunk(note_id: int, requested_chunk_id: int | None) -> dict[str, object]:
    with db_session() as conn:
        if requested_chunk_id is not None:
            row = conn.execute(
                """
                SELECT id, note_id, heading, heading_path, content
                FROM chunks
                WHERE id = ? AND note_id = ?
                """,
                (requested_chunk_id, note_id),
            ).fetchone()
            if row is None:
                raise NotFoundError("Requested note section was not found.")
            return dict(row)

        rows = conn.execute(
            """
            SELECT id, note_id, heading, heading_path, content
            FROM chunks
            WHERE note_id = ?
            ORDER BY order_index ASC
            """,
            (note_id,),
        ).fetchall()
        if not rows:
            raise NotFoundError("This note has no readable sections.")

        # Prefer richer subsection chunks (>= 120 chars) so questions have substance.
        rich_rows = [row for row in rows if len(str(row["content"])) >= 120]
        chosen = random.choice(rich_rows if rich_rows else rows)
        return dict(chosen)


async def start_viva_session(
    note_id: int,
    language: LanguageChoice,
    chunk_id: int | None = None,
) -> VivaSessionResponse:
    with db_session() as conn:
        note_row = conn.execute(
            "SELECT id, title FROM notes WHERE id = ?",
            (note_id,),
        ).fetchone()
        if note_row is None:
            raise NotFoundError(f"Note {note_id} not found.")

    chunk = _pick_chunk(note_id=note_id, requested_chunk_id=chunk_id)
    generated = await generate_viva_question(
        heading_path=str(chunk["heading_path"]),
        note_chunk=str(chunk["content"]),
        language=language,
    )

    with db_session() as conn:
        cursor = conn.execute(
            """
            INSERT INTO viva_sessions (note_id, language, status)
            VALUES (?, ?, 'active')
            """,
            (note_id, language),
        )
        session_id = int(cursor.lastrowid)

        conn.execute(
            """
            INSERT INTO viva_turns (
                session_id, chunk_id, turn_index, question, key_points_json
            )
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                session_id,
                int(chunk["id"]),
                0,
                generated.question,
                json.dumps(generated.key_points, ensure_ascii=False),
            ),
        )

    session = get_viva_session(session_id)
    session.model_used = generated.model_used
    return session


async def submit_viva_answer(
    *,
    session_id: int,
    audio_bytes: bytes | None = None,
    audio_filename: str = "answer.webm",
    text_answer: str | None = None,
) -> VivaAnswerResponse:
    cleaned_text = (text_answer or "").strip()
    if not audio_bytes and not cleaned_text:
        raise BadInputError("Provide either a voice recording or a text answer.")

    with db_session() as conn:
        session_row = conn.execute(
            "SELECT id, note_id, language, status FROM viva_sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
        if session_row is None:
            raise NotFoundError(f"Viva session {session_id} not found.")

        turn_row = conn.execute(
            """
            SELECT
                t.id,
                t.turn_index,
                t.chunk_id,
                t.question,
                t.key_points_json,
                c.heading_path,
                c.content AS source_snippet
            FROM viva_turns t
            JOIN chunks c ON c.id = t.chunk_id
            WHERE t.session_id = ? AND t.user_transcript IS NULL
            ORDER BY t.turn_index DESC
            LIMIT 1
            """,
            (session_id,),
        ).fetchone()
        if turn_row is None:
            raise NotFoundError("No pending question found in this viva session.")

    language_key = str(session_row["language"])
    if language_key not in LANGUAGE_CONFIG:
        language_key = "english"
    lang_info = LANGUAGE_CONFIG[language_key]

    detected_language: str | None = None
    input_mode: str = "text"
    transcript: str = cleaned_text

    if audio_bytes:
        input_mode = "audio"
        stt_result = await transcribe_audio(
            audio_bytes=audio_bytes,
            filename=audio_filename,
            language_code="unknown",
        )
        transcript = stt_result.transcript.strip()
        detected_language = stt_result.language_code
        if not transcript:
            raise BadInputError(
                "Could not hear any speech in the recording. Please try speaking again or use the text box."
            )

    expected_key_points = parse_json_list(turn_row["key_points_json"])
    prism_result = await score_explanation(
        heading_path=str(turn_row["heading_path"]),
        note_chunk=str(turn_row["source_snippet"]),
        question=str(turn_row["question"]),
        expected_key_points=expected_key_points,
        user_transcript=transcript,
    )

    viva_reply = await generate_viva_response(
        heading_path=str(turn_row["heading_path"]),
        note_chunk=str(turn_row["source_snippet"]),
        previous_question=str(turn_row["question"]),
        expected_key_points=expected_key_points,
        user_transcript=transcript,
        language=language_key,
        prism_result=prism_result,
    )

    answered_turn_id = int(turn_row["id"])
    next_turn_index = int(turn_row["turn_index"]) + 1
    chunk_id = int(turn_row["chunk_id"])

    prism_scores_json: str | None = None
    if prism_result.label is not None:
        prism_scores_json = json.dumps(
            {
                "probabilities": prism_result.probabilities,
                "confidence": prism_result.confidence or 0.0,
                "model": prism_result.model_used or "sarvam-prism",
            },
            ensure_ascii=False,
        )

    with db_session() as conn:
        conn.execute(
            """
            UPDATE viva_turns
            SET
                user_transcript = ?,
                prism_label = ?,
                prism_scores_json = ?,
                feedback = ?,
                missed_points_json = ?
            WHERE id = ?
            """,
            (
                transcript,
                prism_result.label,
                prism_scores_json,
                viva_reply.feedback,
                json.dumps(viva_reply.missed_points, ensure_ascii=False),
                answered_turn_id,
            ),
        )
        cursor = conn.execute(
            """
            INSERT INTO viva_turns (
                session_id, chunk_id, turn_index, question, key_points_json
            )
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                session_id,
                chunk_id,
                next_turn_index,
                viva_reply.followup_question,
                json.dumps(viva_reply.followup_key_points, ensure_ascii=False),
            ),
        )
        next_turn_id = int(cursor.lastrowid)

    spoken_text = f"{viva_reply.feedback} {viva_reply.followup_question}".strip()
    speech = await synthesize_speech(
        text=spoken_text,
        language_code=lang_info["tts_language_code"],
    )

    session = get_viva_session(session_id)
    session.model_used = viva_reply.model_used

    answered_turn = next(turn for turn in session.turns if turn.id == answered_turn_id)
    next_turn = next(turn for turn in session.turns if turn.id == next_turn_id)

    return VivaAnswerResponse(
        session=session,
        answered_turn=answered_turn,
        next_turn=next_turn,
        input_mode=input_mode,  # type: ignore[arg-type]
        detected_language=detected_language,
        prism_error=prism_result.error,
        audio_base64=speech.audio_base64,
        audio_mime_type=speech.mime_type,
        tts_model_used=speech.model_used,
        tts_speaker_used=speech.speaker_used,
        tts_error=speech.error,
    )


def get_viva_session(session_id: int) -> VivaSessionResponse:
    with db_session() as conn:
        session_row = conn.execute(
            """
            SELECT s.id, s.note_id, s.language, s.status, s.created_at, n.title AS note_title
            FROM viva_sessions s
            JOIN notes n ON n.id = s.note_id
            WHERE s.id = ?
            """,
            (session_id,),
        ).fetchone()
        if session_row is None:
            raise NotFoundError(f"Viva session {session_id} not found.")

        turn_rows = conn.execute(
            """
            SELECT
                t.id,
                t.turn_index,
                t.chunk_id,
                t.question,
                t.key_points_json,
                t.user_transcript,
                t.prism_label,
                t.prism_scores_json,
                t.feedback,
                t.missed_points_json,
                c.heading,
                c.heading_path,
                c.content AS source_snippet
            FROM viva_turns t
            JOIN chunks c ON c.id = t.chunk_id
            WHERE t.session_id = ?
            ORDER BY t.turn_index ASC
            """,
            (session_id,),
        ).fetchall()

    language_key = str(session_row["language"])
    if language_key not in LANGUAGE_CONFIG:
        language_key = "english"
    language_label = LANGUAGE_CONFIG[language_key]["label"]

    turns = [
        VivaTurnOut(
            id=int(row["id"]),
            turn_index=int(row["turn_index"]),
            chunk_id=int(row["chunk_id"]),
            heading=str(row["heading"]),
            heading_path=str(row["heading_path"]),
            question=str(row["question"]),
            key_points=parse_json_list(row["key_points_json"]),
            source_snippet=str(row["source_snippet"]),
            user_transcript=row["user_transcript"],
            prism_label=row["prism_label"],
            prism_scores=_parse_prism_scores(row["prism_label"], row["prism_scores_json"]),
            feedback=row["feedback"],
            missed_points=parse_json_list(row["missed_points_json"]),
        )
        for row in turn_rows
    ]

    return VivaSessionResponse(
        session_id=int(session_row["id"]),
        note_id=int(session_row["note_id"]),
        note_title=str(session_row["note_title"]),
        language=language_key,  # type: ignore[arg-type]
        language_label=language_label,
        status=str(session_row["status"]),
        turns=turns,
        created_at=str(session_row["created_at"]),
    )
