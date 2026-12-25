from __future__ import annotations

import re
import uuid
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile

from app.config import SAMPLE_NOTES_DIR
from app.db import db_session
from app.models import ChunkOut, NoteDetail, NoteSummary
from app.services.markdown_parser import extract_title, parse_markdown_chunks

router = APIRouter(prefix="/api/notes", tags=["notes"])

SLUG_RE = re.compile(r"[^a-z0-9]+")


def _slugify(value: str) -> str:
    slug = SLUG_RE.sub("-", value.lower()).strip("-")
    return slug or "note"


def _store_note(
    *,
    slug: str,
    filename: str,
    content: str,
    source: str,
    update_if_exists: bool = False,
) -> int:
    fallback_title = Path(filename).stem
    title = extract_title(content, fallback=fallback_title)
    chunks = parse_markdown_chunks(content, fallback_title=title)

    with db_session() as conn:
        existing = conn.execute(
            "SELECT id FROM notes WHERE slug = ?",
            (slug,),
        ).fetchone()

        if existing is not None:
            note_id = int(existing["id"])
            if not update_if_exists:
                return note_id
            conn.execute(
                """
                UPDATE notes
                SET title = ?, filename = ?, source = ?, content = ?
                WHERE id = ?
                """,
                (title, filename, source, content, note_id),
            )
            conn.execute("DELETE FROM chunks WHERE note_id = ?", (note_id,))
        else:
            cursor = conn.execute(
                """
                INSERT INTO notes (slug, title, filename, source, content)
                VALUES (?, ?, ?, ?, ?)
                """,
                (slug, title, filename, source, content),
            )
            note_id = int(cursor.lastrowid)

        conn.executemany(
            """
            INSERT INTO chunks (note_id, heading, heading_path, level, content, order_index)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            [
                (note_id, c.heading, c.heading_path, c.level, c.content, c.order_index)
                for c in chunks
            ],
        )

    return note_id


def seed_sample_notes() -> int:
    if not SAMPLE_NOTES_DIR.is_dir():
        return 0
    count = 0
    for md_path in sorted(SAMPLE_NOTES_DIR.glob("*.md")):
        content = md_path.read_text(encoding="utf-8")
        slug = f"sample-{_slugify(md_path.stem)}"
        _store_note(
            slug=slug,
            filename=md_path.name,
            content=content,
            source="sample",
            update_if_exists=False,
        )
        count += 1
    return count


@router.get("", response_model=list[NoteSummary])
def list_notes() -> list[NoteSummary]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT
                n.id,
                n.slug,
                n.title,
                n.filename,
                n.source,
                n.created_at,
                COUNT(c.id) AS chunk_count
            FROM notes n
            LEFT JOIN chunks c ON c.note_id = n.id
            GROUP BY n.id
            ORDER BY CASE WHEN n.source = 'upload' THEN 0 ELSE 1 END, n.id ASC
            """
        ).fetchall()

    return [
        NoteSummary(
            id=int(row["id"]),
            slug=str(row["slug"]),
            title=str(row["title"]),
            filename=str(row["filename"]),
            source=str(row["source"]),
            chunk_count=int(row["chunk_count"]),
            created_at=str(row["created_at"]),
        )
        for row in rows
    ]


@router.get("/{note_id}", response_model=NoteDetail)
def get_note(note_id: int) -> NoteDetail:
    with db_session() as conn:
        note_row = conn.execute(
            """
            SELECT id, slug, title, filename, source, created_at
            FROM notes
            WHERE id = ?
            """,
            (note_id,),
        ).fetchone()
        if note_row is None:
            raise HTTPException(status_code=404, detail="Note not found.")

        chunk_rows = conn.execute(
            """
            SELECT id, heading, heading_path, level, content, order_index
            FROM chunks
            WHERE note_id = ?
            ORDER BY order_index ASC
            """,
            (note_id,),
        ).fetchall()

    chunks = [
        ChunkOut(
            id=int(row["id"]),
            heading=str(row["heading"]),
            heading_path=str(row["heading_path"]),
            level=int(row["level"]),
            content=str(row["content"]),
            order_index=int(row["order_index"]),
        )
        for row in chunk_rows
    ]

    return NoteDetail(
        id=int(note_row["id"]),
        slug=str(note_row["slug"]),
        title=str(note_row["title"]),
        filename=str(note_row["filename"]),
        source=str(note_row["source"]),
        chunk_count=len(chunks),
        created_at=str(note_row["created_at"]),
        chunks=chunks,
    )


@router.post("/upload", response_model=NoteDetail, status_code=201)
async def upload_note(file: UploadFile = File(...)) -> NoteDetail:
    filename = Path(file.filename or "note.md").name
    if not filename.lower().endswith((".md", ".markdown")):
        raise HTTPException(status_code=400, detail="Only Markdown (.md) files are supported.")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw_bytes) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Markdown file must be under 2 MB.")

    try:
        content = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="File must be valid UTF-8 text.") from exc

    slug = f"upload-{_slugify(Path(filename).stem)}-{uuid.uuid4().hex[:8]}"
    note_id = _store_note(
        slug=slug,
        filename=filename,
        content=content,
        source="upload",
        update_if_exists=False,
    )
    return get_note(note_id)
