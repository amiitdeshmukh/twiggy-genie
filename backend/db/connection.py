"""Database connection lifecycle for Neon PostgreSQL (prod) and SQLite (local/tests)."""
import os
import sqlite3
from contextlib import asynccontextmanager, closing, contextmanager
from time import monotonic

import psycopg

from core.config import DB_CONNECT_TIMEOUT_SECONDS, DB_IDLE_PROBE_SECONDS

DATABASE_URL = os.getenv("DATABASE_URL")
DB_PATH = os.getenv("TWIGGY_DB")

_connection = None
_last_use = 0.0


def close_connection():
    """Close and clear the cached PostgreSQL connection if open."""
    global _connection
    if _connection is not None:
        _connection.close()
        _connection = None


@asynccontextmanager
async def lifespan(app):
    """Close the shared database connection cleanly on app shutdown."""
    try:
        yield
    finally:
        close_connection()


@contextmanager
def connection():
    """Reuse one autocommit Psycopg connection; probe idle connections before writing."""
    global _connection, _last_use
    if not DATABASE_URL:
        if not DB_PATH:
            raise RuntimeError("Set DATABASE_URL for Neon PostgreSQL")
        with closing(sqlite3.connect(DB_PATH)) as db, db:
            yield db
        return

    if _connection and not _connection.closed and monotonic() - _last_use > DB_IDLE_PROBE_SECONDS:
        try:
            _connection.execute("SELECT 1")
        except psycopg.OperationalError:
            close_connection()
    if _connection is None or _connection.closed:
        _connection = psycopg.connect(DATABASE_URL, autocommit=True, connect_timeout=DB_CONNECT_TIMEOUT_SECONDS)
    try:
        yield _connection
    except psycopg.OperationalError:
        close_connection()
        raise
    _last_use = monotonic()
