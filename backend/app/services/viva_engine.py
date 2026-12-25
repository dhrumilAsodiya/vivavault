from __future__ import annotations

import json
import random

from app.config import LANGUAGE_CONFIG
from app.db import db_session, parse_json_list
from app.models import LanguageChoice, VivaSessionResponse, VivaTurnOut
from app.services.sarvam_client import generate_viva_question


class NotFoundError(LookupError):
    """Raised when a requested note, chunk, or session does not exist."""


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

        # Prefer richer subsection chunks (>= 120 chars) so the first question has substance.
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
        note_title = str(note_row["title"])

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
