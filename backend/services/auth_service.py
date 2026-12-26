"""Authentication, session lifecycle and saved user addresses."""
import secrets
from functools import lru_cache
from hashlib import sha256
from time import time

from langchain_core.rate_limiters import InMemoryRateLimiter

from db.data import USERS
from core.config import LOGIN_RATE_LIMIT_PER_MIN, MAX_SESSIONS_PER_USER, SESSION_TTL_SECONDS
from core.errors import RateLimitError, UnauthorizedError
from db import store


def resolve_user(authorization_header: str) -> str:
    scheme, _, token = authorization_header.partition(" ")
    key = sha256(token.strip().encode()).hexdigest()
    session = store.STATE["tokens"].get(key) if scheme.casefold() == "bearer" else None
    if not isinstance(session, dict) or session["expires_at"] <= time() or session["user_id"] not in USERS:
        raise UnauthorizedError("Valid Bearer token required")
    return session["user_id"]


@lru_cache
def login_limit(account: str) -> InMemoryRateLimiter:
    bucket = InMemoryRateLimiter(
        requests_per_second=LOGIN_RATE_LIMIT_PER_MIN / 60,
        max_bucket_size=LOGIN_RATE_LIMIT_PER_MIN,
    )
    bucket.available_tokens = LOGIN_RATE_LIMIT_PER_MIN
    return bucket


def issue_session(user_id: str) -> str:
    token = secrets.token_hex(32)
    with store.LOCK:
        now = time()
        sessions = {
            key: session for key, session in store.STATE["tokens"].items()
            if isinstance(session, dict) and session["expires_at"] > now
        }
        owned = [key for key, session in sessions.items() if session["user_id"] == user_id]
        for key in owned[:-(MAX_SESSIONS_PER_USER - 1)]:
            del sessions[key]
        sessions[sha256(token.encode()).hexdigest()] = {
            "user_id": user_id,
            "expires_at": now + SESSION_TTL_SECONDS,
        }
        store.persist({**store.STATE, "tokens": sessions})
    return token


def login(email: str, password: str) -> dict:
    normalized = email.strip().casefold()
    account = normalized if any(user["email"] == normalized for user in USERS.values()) else "unknown"
    if not login_limit(account).acquire(blocking=False):
        raise RateLimitError("Too many login attempts. Try again shortly.")
    raw_password = password.encode()
    for user_id, user in USERS.items():
        if user["email"] == normalized and secrets.compare_digest(user["password"].encode(), raw_password):
            return {
                "token": issue_session(user_id),
                "user": {"id": user_id, "name": user["name"], "email": user["email"]},
            }
    raise UnauthorizedError("Invalid email or password")


def list_addresses(user_id: str) -> list[dict]:
    return USERS[user_id]["addresses"]
