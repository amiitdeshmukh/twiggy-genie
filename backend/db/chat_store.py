"""Dedicated chat_messages table: 30-day per-user chat history, separate from kv."""
import json
import secrets
from threading import Lock
from time import time

from db import connection as db_conn

RETENTION_SECONDS = 30 * 86_400
_INIT_LOCK = Lock()
_INITIALIZED_TARGET: str | None = None


def _ensure_table(db) -> None:
    global _INITIALIZED_TARGET
    target = db_conn.DATABASE_URL or db_conn.DB_PATH or ""
    if _INITIALIZED_TARGET == target:
        return
    with _INIT_LOCK:
        if _INITIALIZED_TARGET == target:
            return
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS chat_messages (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                message TEXT NOT NULL,
                label TEXT NOT NULL,
                reply TEXT NOT NULL,
                tools_json TEXT NOT NULL,
                created_at DOUBLE PRECISION NOT NULL
            )
            """
        )
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_chat_messages_user_time ON chat_messages (user_id, created_at DESC)"
        )
        _INITIALIZED_TARGET = target


def _param() -> str:
    return "%s" if db_conn.DATABASE_URL else "?"


def save_turn(user_id: str, *, message: str, label: str, reply: str, tools: list[dict], created_at: float | None = None) -> None:
    now = created_at if created_at is not None else time()
    cutoff = now - RETENTION_SECONDS
    p = _param()
    row_id = "MSG" + secrets.token_hex(8).upper()
    with db_conn.connection() as db:
        _ensure_table(db)
        db.execute(
            f"DELETE FROM chat_messages WHERE user_id = {p} AND created_at < {p}",
            (user_id, cutoff),
        )
        db.execute(
            f"INSERT INTO chat_messages (id, user_id, message, label, reply, tools_json, created_at) "
            f"VALUES ({p}, {p}, {p}, {p}, {p}, {p}, {p})",
            (row_id, user_id, message, label, reply, json.dumps(tools, ensure_ascii=False), now),
        )


def list_turns(user_id: str, limit: int = 50) -> list[dict]:
    cutoff = time() - RETENTION_SECONDS
    p = _param()
    with db_conn.connection() as db:
        _ensure_table(db)
        rows = db.execute(
            f"SELECT message, label, reply, tools_json, created_at FROM chat_messages "
            f"WHERE user_id = {p} AND created_at >= {p} ORDER BY created_at DESC LIMIT {p}",
            (user_id, cutoff, limit),
        ).fetchall()
    return [
        {
            "message": r[0],
            "label": r[1],
            "reply": r[2],
            "tools": json.loads(r[3]),
            "created_at": r[4],
        }
        for r in reversed(rows)
    ]


def clear_turns(user_id: str) -> None:
    p = _param()
    with db_conn.connection() as db:
        _ensure_table(db)
        db.execute(f"DELETE FROM chat_messages WHERE user_id = {p}", (user_id,))
