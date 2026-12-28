"""Authentication, signup, salted password hashing, sessions and saved user addresses."""
import hashlib
import secrets
from functools import lru_cache
from hashlib import sha256
from time import time

from langchain_core.rate_limiters import InMemoryRateLimiter

from core.config import CITY_CENTERS, LOGIN_RATE_LIMIT_PER_MIN, MAX_SESSIONS_PER_USER, SESSION_TTL_SECONDS
from core.errors import BusinessRuleError, ConflictError, RateLimitError, UnauthorizedError
from db import store
from db.data import USERS
from services.guardrails import normalize_allergens


def hash_password(password: str) -> str:
    """Hash a plaintext password with a random salt using scrypt."""
    salt = secrets.token_hex(16)
    derived = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
    return f"scrypt${salt}${derived}"


def verify_password(password: str, stored: str) -> bool:
    """Verify a plaintext password against a stored scrypt hash in constant time."""
    if stored.startswith("scrypt$"):
        _, salt, expected = stored.split("$", 2)
        derived = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1).hex()
        return secrets.compare_digest(derived, expected)
    return secrets.compare_digest(stored.encode(), password.encode())


def all_users() -> dict[str, dict]:
    """Combine seeded evaluator accounts with persisted signed-up users."""
    return {**USERS, **store.STATE.get("users", {})}


def get_user(user_id: str) -> dict | None:
    """Look up a user record from persisted signups or seeded test accounts."""
    return store.STATE.get("users", {}).get(user_id) or USERS.get(user_id)


def resolve_user(authorization_header: str) -> str:
    """Validate a Bearer Authorization header and return the owning user ID."""
    scheme, _, token = authorization_header.partition(" ")
    key = sha256(token.strip().encode()).hexdigest()
    session = store.STATE["tokens"].get(key) if scheme.casefold() == "bearer" else None
    if not isinstance(session, dict) or session["expires_at"] <= time() or get_user(session["user_id"]) is None:
        raise UnauthorizedError("Valid Bearer token required")
    return session["user_id"]


@lru_cache
def login_limit(account: str) -> InMemoryRateLimiter:
    """Return the per-account in-memory rate-limiter bucket."""
    bucket = InMemoryRateLimiter(
        requests_per_second=LOGIN_RATE_LIMIT_PER_MIN / 60,
        max_bucket_size=LOGIN_RATE_LIMIT_PER_MIN,
    )
    bucket.available_tokens = LOGIN_RATE_LIMIT_PER_MIN
    return bucket


def issue_session(user_id: str) -> str:
    """Mint a 24-hour Bearer token, store its SHA-256 digest and prune old sessions."""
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


def signup(
    *,
    name: str,
    email: str,
    password: str,
    city: str,
    address_line: str,
    pincode: str,
    diet: str = "nonveg",
    allergens: list[str] | None = None,
    budget: int | None = None,
) -> dict:
    """Create a new user with hashed password, Home address and dietary profile."""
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
        lat, lng, _ = CITY_CENTERS.get(city, (12.9716, 77.5946, "560001"))
        user_record = {
            "name": name.strip(),
            "email": normalized,
            "password_hash": hash_password(password),
            "profile": {
                "diet": diet,
                "allergens": normalize_allergens(allergens),
                "city": city,
                "budget": budget,
            },
            "addresses": [{
                "id": address_id,
                "label": "Home",
                "line": address_line.strip(),
                "city": city,
                "pincode": pincode,
                "lat": lat,
                "lng": lng,
            }],
        }
        store.save("users", user_id, user_record)

    return {
        "token": issue_session(user_id),
        "user": {"id": user_id, "name": user_record["name"], "email": normalized},
    }


def create_eval_user(*, diet: str = "nonveg", allergens: list[str] | None = None, city: str = "Bengaluru", budget: int | None = None) -> dict:
    """Create a fresh isolated user with a custom dietary/allergen profile for automated evals."""
    if not login_limit("eval_token").acquire(blocking=False):
        raise RateLimitError("Too many eval token requests. Try again shortly.")
    city_name = next((c for c in CITY_CENTERS if c.casefold() == city.strip().casefold()), "Bengaluru")
    lat, lng, pincode = CITY_CENTERS[city_name]
    with store.LOCK:
        users = all_users()
        user_id = "UE" + secrets.token_hex(4).upper()
        while user_id in users:
            user_id = "UE" + secrets.token_hex(4).upper()
        address_id = "A" + secrets.token_hex(3).upper()
        email = f"eval-{user_id.lower()}@twiggy.in"
        user_record = {
            "name": f"Eval {user_id}",
            "email": email,
            "password_hash": hash_password(secrets.token_hex(16)),
            "profile": {
                "diet": diet,
                "allergens": normalize_allergens(allergens),
                "city": city_name,
                "budget": budget,
            },
            "addresses": [{
                "id": address_id,
                "label": "Home",
                "line": f"100 Eval Street, {city_name}",
                "city": city_name,
                "pincode": pincode,
                "lat": lat,
                "lng": lng,
            }],
        }
        # Keep stored eval users bounded so repeated eval runs cannot bloat the state row.
        stored_users = store.STATE.get("users", {}).copy()
        eval_ids = [uid for uid in stored_users if uid.startswith("UE")]
        for stale in eval_ids[:-99]:
            stored_users.pop(stale, None)
        stored_users[user_id] = user_record
        store.persist({**store.STATE, "users": stored_users})
    return {"token": issue_session(user_id), "user_id": user_id, "profile": user_record["profile"]}


def revoke_session(authorization_header: str) -> None:
    """Delete the caller's hashed session token from storage."""
    scheme, _, token = authorization_header.partition(" ")
    if scheme.casefold() != "bearer" or not token.strip():
        raise UnauthorizedError("Valid Bearer token required")
    digest = sha256(token.strip().encode()).hexdigest()
    with store.LOCK:
        tokens = store.STATE.get("tokens", {}).copy()
        if digest not in tokens:
            raise UnauthorizedError("Valid Bearer token required")
        tokens.pop(digest, None)
        store.persist({**store.STATE, "tokens": tokens})


def get_profile(user_id: str) -> dict:
    """Return a user's dietary, allergen, city and budget profile."""
    user = get_user(user_id)
    if not user:
        return {"diet": "nonveg", "allergens": [], "city": "Bengaluru", "budget": None}
    saved = user.get("profile")
    if isinstance(saved, dict):
        return saved
    city = user["addresses"][0]["city"] if user.get("addresses") else "Bengaluru"
    return {"diet": "nonveg", "allergens": [], "city": city, "budget": None}


def update_profile(user_id: str, *, diet: str | None = None, allergens: list[str] | None = None, budget: int | None = None) -> dict:
    """Persist updated diet, allergen or budget preferences for a user."""
    with store.LOCK:
        user = get_user(user_id)
        if not user:
            raise UnauthorizedError("Valid Bearer token required")
        updated_user = dict(user)
        profile = dict(get_profile(user_id))
        if diet is not None:
            profile["diet"] = diet
        if allergens is not None:
            profile["allergens"] = normalize_allergens(allergens)
        if budget is not None:
            profile["budget"] = budget
        updated_user["profile"] = profile
        store.save("users", user_id, updated_user)
        return profile


def login(email: str, password: str) -> dict:
    """Check rate limit and credentials, then return a new session token and user info."""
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
    """Return a user's saved addresses with public fields only."""
    user = get_user(user_id)
    if not user:
        return []
    return [{k: a[k] for k in ("id", "label", "line", "city", "pincode")} for a in user["addresses"]]


def list_addresses_raw(user_id: str) -> list[dict]:
    """Return a user's saved addresses including internal lat/lng coordinates."""
    user = get_user(user_id)
    return user["addresses"] if user else []
