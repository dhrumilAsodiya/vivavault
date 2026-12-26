from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from typing import Iterator

from app.config import DB_PATH


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _ensure_column(
    conn: sqlite3.Connection,
    table: str,
    column: str,
    definition: str,
) -> None:
    rows = conn.execute(f"PRAGMA table_info({table});").fetchall()
    existing = {str(row["name"]) for row in rows}
    if column not in existing:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition};")


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                filename TEXT NOT NULL,
                source TEXT NOT NULL DEFAULT 'upload',
                content TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                note_id INTEGER NOT NULL,
                heading TEXT NOT NULL,
                heading_path TEXT NOT NULL,
                level INTEGER NOT NULL,
                content TEXT NOT NULL,
                order_index INTEGER NOT NULL,
                FOREIGN KEY (note_id) REFERENCES notes (id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS viva_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                note_id INTEGER NOT NULL,
                language TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'active',
                target_questions INTEGER NOT NULL DEFAULT 5,
                duration_seconds INTEGER NOT NULL DEFAULT 300,
                completed_at TEXT,
                source_session_id INTEGER,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (note_id) REFERENCES notes (id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS viva_turns (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id INTEGER NOT NULL,
                chunk_id INTEGER NOT NULL,
                turn_index INTEGER NOT NULL,
                question TEXT NOT NULL,
                key_points_json TEXT NOT NULL,
                user_transcript TEXT,
                prism_label TEXT,
                prism_scores_json TEXT,
                feedback TEXT,
                missed_points_json TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (session_id) REFERENCES viva_sessions (id) ON DELETE CASCADE,
                FOREIGN KEY (chunk_id) REFERENCES chunks (id) ON DELETE CASCADE
            );
            """
        )
        # Idempotent migrations for databases created during Phases 1-3.
        _ensure_column(conn, "viva_sessions", "target_questions", "INTEGER NOT NULL DEFAULT 5")
        _ensure_column(conn, "viva_sessions", "duration_seconds", "INTEGER NOT NULL DEFAULT 300")
        _ensure_column(conn, "viva_sessions", "completed_at", "TEXT")
        _ensure_column(conn, "viva_sessions", "source_session_id", "INTEGER")


def parse_json_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        if isinstance(data, list):
            return [str(item) for item in data]
    except json.JSONDecodeError:
        pass
    return []
