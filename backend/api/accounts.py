"""Sign-in, sessions and saved addresses."""
import secrets
from functools import lru_cache
from hashlib import sha256
from time import time

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from langchain_core.rate_limiters import InMemoryRateLimiter

from . import store
from .data import USERS

router = APIRouter()


def current_user(request: Request):
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    key = sha256(token.strip().encode()).hexdigest()
    session = store.STATE["tokens"].get(key) if scheme.casefold() == "bearer" else None
    if not isinstance(session, dict) or session["expires_at"] <= time() or session["user_id"] not in USERS:
        raise HTTPException(401, {"code": "unauthorized", "message": "Valid Bearer token required"})
    return session["user_id"]


@lru_cache
def login_limit(account):
    bucket = InMemoryRateLimiter(requests_per_second=12 / 60, max_bucket_size=12)
    bucket.available_tokens = 12
    return bucket


def issue_session(user_id):
    token = secrets.token_hex(32)
    with store.LOCK:
        now = time()
        sessions = {
            key: session for key, session in store.STATE["tokens"].items()
            if isinstance(session, dict) and session["expires_at"] > now
        }
        owned = [key for key, session in sessions.items() if session["user_id"] == user_id]
        for key in owned[:-9]:
            del sessions[key]
        sessions[sha256(token.encode()).hexdigest()] = {"user_id": user_id, "expires_at": now + 86400}
        store.persist({**store.STATE, "tokens": sessions})
    return token


@router.post("/auth/login")
def login(credentials: dict[str, str]):
    email = credentials.get("email", "").strip().casefold()
    account = email if any(user["email"] == email for user in USERS.values()) else "unknown"
    if not login_limit(account).acquire(blocking=False):
        raise HTTPException(429, {"code": "rate_limited", "message": "Too many login attempts. Try again shortly."})
    password = credentials.get("password", "").encode()
    for user_id, user in USERS.items():
        if user["email"] == email and secrets.compare_digest(user["password"].encode(), password):
            token = issue_session(user_id)
            return {"token": token, "user": {"id": user_id, "name": user["name"], "email": user["email"]}}
    raise HTTPException(401, {"code": "unauthorized", "message": "Invalid email or password"})


@router.get("/addresses")
def addresses(request: Request):
    user_id = current_user(request)
    return JSONResponse({"addresses": USERS[user_id]["addresses"]}, headers={"X-Twiggy-User": user_id})
