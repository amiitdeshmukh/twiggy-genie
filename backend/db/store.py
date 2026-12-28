"""State persistence backed by the kv table (transition layer before normalized tables)."""
import json
from threading import Lock

from core.config import ADD_KEY_TTL_SECONDS, LEGACY_ADD_KEY_TTL_SECONDS
from db import connection as db_conn

LOCK = Lock()
ADD_KEY_TTL = ADD_KEY_TTL_SECONDS


def load():
    """Load serialized commerce state from the kv table and migrate legacy ADD TTLs."""
    with db_conn.connection() as db:
        db.execute("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
        row = db.execute("SELECT v FROM kv WHERE k = 'state'").fetchone()
    state = json.loads(row[0]) if row else {"carts": {}, "orders": {}, "used_coupons": {}, "tokens": {}}
    # Older rows stored a 24-hour expiry. Keep the original ADD time across upgrades.
    previous_ttl = state.get("add_key_ttl", LEGACY_ADD_KEY_TTL_SECONDS)
    if previous_ttl != ADD_KEY_TTL:
        for keys in state.get("add_keys", {}).values():
            for key in keys:
                keys[key] += ADD_KEY_TTL - previous_ttl
    state["add_key_ttl"] = ADD_KEY_TTL
    return state


STATE = load()


def save(section, key, value, *changes):
    """Apply one or more section updates to state and persist atomically."""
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
    """Write the state JSON to kv and update in-memory STATE only on success."""
    global STATE
    param = "%s" if db_conn.DATABASE_URL else "?"
    with db_conn.connection() as db:
        db.execute(
            f"INSERT INTO kv VALUES ('state', {param}) ON CONFLICT (k) DO UPDATE SET v = excluded.v",
            (json.dumps(state),),
        )
    STATE = state
