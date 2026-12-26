import json
import os
import sqlite3
from contextlib import asynccontextmanager, closing, contextmanager
from threading import Lock
from time import monotonic

import psycopg

DATABASE_URL = os.getenv("DATABASE_URL")
DB_PATH = os.getenv("TWIGGY_DB")
LOCK = Lock()
ADD_KEY_TTL = 5 * 60


_connection = None
_last_use = 0


def close_connection():
    global _connection
    if _connection is not None:
        _connection.close()
        _connection = None


@asynccontextmanager
async def lifespan(app):
    try:
        yield
    finally:
        close_connection()


@contextmanager
def connection():
    """The single worker serializes writes. Check an idle Neon connection before writing."""
    global _connection, _last_use
    if not DATABASE_URL:
        if not DB_PATH:
            raise RuntimeError("Set DATABASE_URL for Neon PostgreSQL")
        with closing(sqlite3.connect(DB_PATH)) as db, db:
            yield db
        return

    if _connection and not _connection.closed and monotonic() - _last_use > 30:
        try:
            _connection.execute("SELECT 1")
        except psycopg.OperationalError:
            close_connection()
    if _connection is None or _connection.closed:
        _connection = psycopg.connect(DATABASE_URL, autocommit=True, connect_timeout=5)
    try:
        yield _connection
    except psycopg.OperationalError:
        close_connection()
        raise
    _last_use = monotonic()


def load():
    with connection() as db:
        db.execute("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
        row = db.execute("SELECT v FROM kv WHERE k = 'state'").fetchone()
    state = json.loads(row[0]) if row else {"carts": {}, "orders": {}, "used_coupons": {}, "tokens": {}}
    # Older rows stored a 24-hour expiry. Keep the original ADD time across upgrades.
    previous_ttl = state.get("add_key_ttl", 86400)
    if previous_ttl != ADD_KEY_TTL:
        for keys in state.get("add_keys", {}).values():
            for key in keys:
                keys[key] += ADD_KEY_TTL - previous_ttl
    state["add_key_ttl"] = ADD_KEY_TTL
    return state


STATE = load()


def save(section, key, value, *changes):
    state = STATE.copy()
    for section, key, value in ((section, key, value), *changes):
        entries = state.get(section, {}).copy()
        if value is None:
            entries.pop(key, None)
        else:
            entries[key] = value
        state[section] = entries
    persist(state)


def persist(state):
    global STATE
    param = "%s" if DATABASE_URL else "?"
    with connection() as db:
        db.execute(f"INSERT INTO kv VALUES ('state', {param}) ON CONFLICT (k) DO UPDATE SET v = excluded.v", (json.dumps(state),))
    STATE = state
