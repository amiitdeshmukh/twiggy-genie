"""Authentication, signup, salted password hashing, sessions and saved user addresses."""
import hashlib
import secrets
from functools import lru_cache
from hashlib import sha256
from time import time

from langchain_core.rate_limiters import InMemoryRateLimiter

from core.config import LOGIN_RATE_LIMIT_PER_MIN, MAX_SESSIONS_PER_USER, SESSION_TTL_SECONDS
from core.errors import BusinessRuleError, ConflictError, RateLimitError, UnauthorizedError
from db import store
from db.data import USERS


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    derived = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
    return f"scrypt${salt}${derived}"


def verify_password(password: str, stored: str) -> bool:
    if stored.startswith("scrypt$"):
        _, salt, expected = stored.split("$", 2)
        derived = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
        return secrets.compare_digest(derived, expected)
    return secrets.compare_digest(stored.encode(), password.encode())


def all_users() -> dict[str, dict]:
    """Combine seeded evaluator accounts with persisted signed-up users."""
    return {**USERS, **store.STATE.get("users", {})}


def get_user(user_id: str) -> dict | None:
    return store.STATE.get("users", {}).get(user_id) or USERS.get(user_id)


def resolve_user(authorization_header: str) -> str:
    scheme, _, token = authorization_header.partition(" ")
    key = sha256(token.strip().encode()).hexdigest()
    session = store.STATE["tokens"].get(key) if scheme.casefold() == "bearer" else None
    if not isinstance(session, dict) or session["expires_at"] <= time() or get_user(session["user_id"]) is None:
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


def signup(*, name: str, email: str, password: str, city: str, address_line: str, pincode: str) -> dict:
    normalized = email.strip().casefold()
    if "@" not in normalized or "." not in normalized.split("@", 1)[-1]:
        raise BusinessRuleError("invalid_email", "Enter a valid email address")
    if not login_limit("signup").acquire(blocking=False):
        raise RateLimitError("Too many signup attempts. Try again shortly.")

    with store.LOCK:
        users = all_users()
        if any(u["email"] == normalized for u in users.values()):
            raise ConflictError("email_exists", "An account with this email already exists")
        user_id = "U" + secrets.token_hex(4).upper()
        while user_id in users:
            user_id = "U" + secrets.token_hex(4).upper()
        address_id = "A" + secrets.token_hex(3).upper()
        user_record = {
            "name": name.strip(),
            "email": normalized,
            "password_hash": hash_password(password),
            "addresses": [{
                "id": address_id,
                "label": "Home",
                "line": address_line.strip(),
                "city": city,
                "pincode": pincode,
            }],
        }
        store.save("users", user_id, user_record)

    return {
        "token": issue_session(user_id),
        "user": {"id": user_id, "name": user_record["name"], "email": normalized},
    }


def login(email: str, password: str) -> dict:
    normalized = email.strip().casefold()
    users = all_users()
    account = normalized if any(user["email"] == normalized for user in users.values()) else "unknown"
    if not login_limit(account).acquire(blocking=False):
        raise RateLimitError("Too many login attempts. Try again shortly.")
    for user_id, user in users.items():
        stored = user.get("password_hash") or user.get("password", "")
        if user["email"] == normalized and verify_password(password, stored):
            return {
                "token": issue_session(user_id),
                "user": {"id": user_id, "name": user["name"], "email": user["email"]},
            }
    raise UnauthorizedError("Invalid email or password")


def list_addresses(user_id: str) -> list[dict]:
    user = get_user(user_id)
    return user["addresses"] if user else []
