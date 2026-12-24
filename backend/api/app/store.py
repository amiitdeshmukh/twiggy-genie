import json
import os
import sqlite3
from contextlib import closing
from threading import Lock

DATABASE_URL = os.getenv("DATABASE_URL")
DB_PATH = os.getenv("TWIGGY_DB", "twiggy.db")
LOCK = Lock()


def connect():
    if DATABASE_URL:
        import psycopg

        return psycopg.connect(DATABASE_URL)
    return sqlite3.connect(DB_PATH)


def load():
    with closing(connect()) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
        row = db.execute("SELECT v FROM kv WHERE k = 'state'").fetchone()
    return json.loads(row[0]) if row else {"carts": {}, "orders": {}, "used_coupons": {}, "tokens": {}}


STATE = load()


def save(section, key, value):
    entries = STATE[section].copy()
    if value is None:
        entries.pop(key, None)
    else:
        entries[key] = value
    payload = json.dumps({**STATE, section: entries})
    param = "%s" if DATABASE_URL else "?"
    with closing(connect()) as db, db:
        db.execute(f"INSERT INTO kv VALUES ('state', {param}) ON CONFLICT (k) DO UPDATE SET v = excluded.v", (payload,))
    STATE[section] = entries
