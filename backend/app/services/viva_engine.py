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
    VivaSummaryCounts,
    VivaSummaryResponse,
    VivaTurnOut,
)
from app.services.sarvam_client import (
    generate_viva_question,
    generate_viva_response,
    score_explanation,
    synthesize_speech,
    transcribe_audio,
)


class NotFoundError(LookupError):
    """Raised when a requested note, chunk, or session does not exist."""


class BadInputError(ValueError):
    """Raised when a request is invalid for the current session state."""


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


def _pick_chunk(
    note_id: int,
    requested_chunk_id: int | None = None,
    exclude_chunk_ids: set[int] | None = None,
    prefer_chunk_ids: list[int] | None = None,
) -> dict[str, object]:
    excluded = exclude_chunk_ids or set()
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

        rows_by_id = {int(row["id"]): dict(row) for row in rows}
        if prefer_chunk_ids:
            for cid in prefer_chunk_ids:
                if cid in rows_by_id and cid not in excluded:
                    return rows_by_id[cid]

        unvisited = [dict(row) for row in rows if int(row["id"]) not in excluded]
        pool = unvisited if unvisited else [dict(row) for row in rows]
        rich_pool = [row for row in pool if len(str(row["content"])) >= 120]
        return random.choice(rich_pool if rich_pool else pool)


def _get_weak_chunk_ids(session_id: int) -> list[int]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT chunk_id, prism_label, missed_points_json
            FROM viva_turns
            WHERE session_id = ? AND user_transcript IS NOT NULL
            ORDER BY
                CASE prism_label
                    WHEN 'Missed Key Concept' THEN 0
                    WHEN 'Partial' THEN 1
                    ELSE 2
                END,
                turn_index ASC
            """,
            (session_id,),
        ).fetchall()

    seen: set[int] = set()
    weak_ids: list[int] = []
    for row in rows:
        label = str(row["prism_label"] or "")
        missed = parse_json_list(row["missed_points_json"])
        is_weak = label in ("Missed Key Concept", "Partial") or bool(missed)
        cid = int(row["chunk_id"])
        if is_weak and cid not in seen:
            seen.add(cid)
            weak_ids.append(cid)
    return weak_ids


def _pick_next_weak_chunk(
    *,
    note_id: int,
    source_session_id: int,
    visited_chunk_ids: set[int],
) -> dict[str, object] | None:
    weak_ids = _get_weak_chunk_ids(source_session_id)
    remaining = [cid for cid in weak_ids if cid not in visited_chunk_ids]
    if not remaining:
        return None
    return _pick_chunk(note_id=note_id, requested_chunk_id=remaining[0])


def _turn_score_value(turn: VivaTurnOut) -> float | None:
    if turn.prism_scores and turn.prism_scores.probabilities:
        probs = turn.prism_scores.probabilities
        return (
            100.0 * probs.get("Complete", 0.0)
            + 55.0 * probs.get("Partial", 0.0)
            + 10.0 * probs.get("Missed Key Concept", 0.0)
        )
    if turn.prism_label == "Complete":
        return 100.0
    if turn.prism_label == "Partial":
        return 55.0
    if turn.prism_label == "Missed Key Concept":
        return 10.0
    return None


async def start_viva_session(
    note_id: int,
    language: LanguageChoice,
    chunk_id: int | None = None,
    target_questions: int = 5,
    duration_seconds: int = 300,
    source_session_id: int | None = None,
) -> VivaSessionResponse:
    with db_session() as conn:
        note_row = conn.execute(
            "SELECT id, title FROM notes WHERE id = ?",
            (note_id,),
        ).fetchone()
        if note_row is None:
            raise NotFoundError(f"Note {note_id} not found.")

    clamped_questions = max(1, min(5, target_questions))
    clamped_duration = max(60, min(900, duration_seconds))
    chunk = _pick_chunk(note_id=note_id, requested_chunk_id=chunk_id)

    generated = await generate_viva_question(
        heading_path=str(chunk["heading_path"]),
        note_chunk=str(chunk["content"]),
        language=language,
    )

    with db_session() as conn:
        cursor = conn.execute(
            """
            INSERT INTO viva_sessions (
                note_id, language, status, target_questions, duration_seconds, source_session_id
            )
            VALUES (?, ?, 'active', ?, ?, ?)
            """,
            (note_id, language, clamped_questions, clamped_duration, source_session_id),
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


async def retry_weak_spots_session(source_session_id: int) -> VivaSessionResponse:
    source = get_viva_session(source_session_id)
    weak_chunk_ids = _get_weak_chunk_ids(source_session_id)
    if not weak_chunk_ids:
        raise BadInputError("No weak spots found in that session to retry.")

    target_count = max(1, min(5, len(weak_chunk_ids)))
    return await start_viva_session(
        note_id=source.note_id,
        language=source.language,
        chunk_id=weak_chunk_ids[0],
        target_questions=target_count,
        duration_seconds=300,
        source_session_id=source_session_id,
    )


def complete_viva_session(session_id: int) -> VivaSummaryResponse:
    with db_session() as conn:
        row = conn.execute(
            "SELECT id, status FROM viva_sessions WHERE id = ?",
            (session_id,),
        ).fetchone()
        if row is None:
            raise NotFoundError(f"Viva session {session_id} not found.")
        if str(row["status"]) != "completed":
            conn.execute(
                """
                UPDATE viva_sessions
                SET status = 'completed', completed_at = datetime('now')
                WHERE id = ?
                """,
                (session_id,),
            )
    return get_viva_summary(session_id)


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
            """
            SELECT
                id,
                note_id,
                language,
                status,
                target_questions,
                duration_seconds,
                source_session_id
            FROM viva_sessions
            WHERE id = ?
            """,
            (session_id,),
        ).fetchone()
        if session_row is None:
            raise NotFoundError(f"Viva session {session_id} not found.")
        if str(session_row["status"]) == "completed":
            raise BadInputError("This viva session is already completed.")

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

        answered_before = conn.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM viva_turns
            WHERE session_id = ? AND user_transcript IS NOT NULL
            """,
            (session_id,),
        ).fetchone()
        visited_rows = conn.execute(
            "SELECT DISTINCT chunk_id FROM viva_turns WHERE session_id = ?",
            (session_id,),
        ).fetchall()

    language_key = str(session_row["language"])
    if language_key not in LANGUAGE_CONFIG:
        language_key = "english"
    lang_info = LANGUAGE_CONFIG[language_key]
    note_id = int(session_row["note_id"])
    target_questions = int(session_row["target_questions"])
    source_session_id = (
        int(session_row["source_session_id"])
        if session_row["source_session_id"] is not None
        else None
    )
    visited_chunk_ids = {int(row["chunk_id"]) for row in visited_rows}
    answered_after = int(answered_before["cnt"]) + 1 if answered_before else 1
    should_complete = answered_after >= target_questions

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
    current_chunk_id = int(turn_row["chunk_id"])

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

    next_chunk_id = current_chunk_id
    next_question = viva_reply.followup_question
    next_key_points = viva_reply.followup_key_points

    if not should_complete:
        next_chunk: dict[str, object] | None = None
        if source_session_id is not None:
            next_chunk = _pick_next_weak_chunk(
                note_id=note_id,
                source_session_id=source_session_id,
                visited_chunk_ids=visited_chunk_ids,
            )
        elif prism_result.label == "Complete":
            candidate = _pick_chunk(
                note_id=note_id,
                exclude_chunk_ids=visited_chunk_ids,
            )
            if int(candidate["id"]) not in visited_chunk_ids:
                next_chunk = candidate

        if next_chunk is not None:
            try:
                fresh = await generate_viva_question(
                    heading_path=str(next_chunk["heading_path"]),
                    note_chunk=str(next_chunk["content"]),
                    language=language_key,
                )
                next_chunk_id = int(next_chunk["id"])
                next_question = fresh.question
                next_key_points = fresh.key_points
            except Exception:
                # Fall back gracefully to the generated follow-up on the current chunk.
                pass

    next_turn_id: int | None = None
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

        if should_complete:
            conn.execute(
                """
                UPDATE viva_sessions
                SET status = 'completed', completed_at = datetime('now')
                WHERE id = ?
                """,
                (session_id,),
            )
        else:
            cursor = conn.execute(
                """
                INSERT INTO viva_turns (
                    session_id, chunk_id, turn_index, question, key_points_json
                )
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    next_chunk_id,
                    next_turn_index,
                    next_question,
                    json.dumps(next_key_points, ensure_ascii=False),
                ),
            )
            next_turn_id = int(cursor.lastrowid)

    spoken_text = (
        viva_reply.feedback
        if should_complete
        else f"{viva_reply.feedback} {next_question}".strip()
    )
    speech = await synthesize_speech(
        text=spoken_text,
        language_code=lang_info["tts_language_code"],
    )

    session = get_viva_session(session_id)
    session.model_used = viva_reply.model_used

    answered_turn = next(turn for turn in session.turns if turn.id == answered_turn_id)
    next_turn = (
        next((turn for turn in session.turns if turn.id == next_turn_id), None)
        if next_turn_id is not None
        else None
    )

    return VivaAnswerResponse(
        session=session,
        answered_turn=answered_turn,
        next_turn=next_turn,
        session_completed=should_complete,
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
            SELECT
                s.id,
                s.note_id,
                s.language,
                s.status,
                s.target_questions,
                s.duration_seconds,
                s.source_session_id,
                s.completed_at,
                s.created_at,
                n.title AS note_title,
                MAX(
                    0,
                    CAST(
                        (
                            julianday(COALESCE(s.completed_at, datetime('now')))
                            - julianday(s.created_at)
                        ) * 86400 AS INTEGER
                    )
                ) AS elapsed_seconds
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
    duration_seconds = int(session_row["duration_seconds"])
    raw_elapsed = int(session_row["elapsed_seconds"] or 0)
    elapsed_seconds = min(duration_seconds, max(0, raw_elapsed))
    remaining_seconds = max(0, duration_seconds - raw_elapsed)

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
        target_questions=int(session_row["target_questions"]),
        duration_seconds=duration_seconds,
        elapsed_seconds=elapsed_seconds,
        remaining_seconds=remaining_seconds,
        source_session_id=(
            int(session_row["source_session_id"])
            if session_row["source_session_id"] is not None
            else None
        ),
        completed_at=session_row["completed_at"],
        turns=turns,
        created_at=str(session_row["created_at"]),
    )


def get_viva_summary(session_id: int) -> VivaSummaryResponse:
    session = get_viva_session(session_id)
    answered_turns = [turn for turn in session.turns if turn.user_transcript is not None]

    counts = VivaSummaryCounts()
    score_values: list[float] = []
    strengths: list[VivaTurnOut] = []
    weak_spots: list[VivaTurnOut] = []
    weak_chunk_ids: list[int] = []
    seen_weak_chunks: set[int] = set()

    for turn in answered_turns:
        if turn.prism_label == "Complete":
            counts.complete += 1
            strengths.append(turn)
        elif turn.prism_label == "Partial":
            counts.partial += 1
        elif turn.prism_label == "Missed Key Concept":
            counts.missed += 1
        else:
            counts.unscored += 1

        value = _turn_score_value(turn)
        if value is not None:
            score_values.append(value)

        is_weak = (
            turn.prism_label in ("Partial", "Missed Key Concept")
            or len(turn.missed_points) > 0
        )
        if is_weak:
            weak_spots.append(turn)
            if turn.chunk_id not in seen_weak_chunks:
                seen_weak_chunks.add(turn.chunk_id)
                weak_chunk_ids.append(turn.chunk_id)

    mastery_score = (
        round(sum(score_values) / len(score_values), 1)
        if score_values
        else 0.0
    )

    return VivaSummaryResponse(
        session_id=session.session_id,
        note_id=session.note_id,
        note_title=session.note_title,
        language=session.language,
        language_label=session.language_label,
        status=session.status,
        target_questions=session.target_questions,
        answered_count=len(answered_turns),
        duration_seconds=session.duration_seconds,
        duration_used_seconds=session.elapsed_seconds,
        mastery_score=mastery_score,
        counts=counts,
        strengths=strengths,
        weak_spots=weak_spots,
        weak_chunk_ids=weak_chunk_ids,
        turns=answered_turns,
        source_session_id=session.source_session_id,
        created_at=session.created_at,
        completed_at=session.completed_at,
    )
