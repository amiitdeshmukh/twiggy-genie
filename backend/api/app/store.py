import json
import os
import sqlite3
from contextlib import closing
from threading import Lock

DATABASE_URL = os.getenv("DATABASE_URL")
DB_PATH = os.getenv("TWIGGY_DB")
LOCK = Lock()


def connect():
    if DATABASE_URL:
        import psycopg

        return psycopg.connect(DATABASE_URL)
    if DB_PATH:
        return sqlite3.connect(DB_PATH)
    raise RuntimeError("Set DATABASE_URL for Neon PostgreSQL")


def load():
    with closing(connect()) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
        row = db.execute("SELECT v FROM kv WHERE k = 'state'").fetchone()
    return json.loads(row[0]) if row else {"carts": {}, "orders": {}, "used_coupons": {}, "tokens": {}}


STATE = load()


def save(section, key, value, *changes):
    state = STATE.copy()
    for section, key, value in ((section, key, value), *changes):
        entries = state[section].copy()
        if value is None:
            entries.pop(key, None)
        else:
            entries[key] = value
        state[section] = entries
    persist(state)


def persist(state):
    global STATE
    param = "%s" if DATABASE_URL else "?"
    with closing(connect()) as db, db:
        db.execute(f"INSERT INTO kv VALUES ('state', {param}) ON CONFLICT (k) DO UPDATE SET v = excluded.v", (json.dumps(state),))
    STATE = state
