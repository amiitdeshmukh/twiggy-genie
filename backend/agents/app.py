"""Chat endpoint: authenticates, rate limits and streams one turn as SSE."""
import asyncio
import json
import logging
import os
from functools import lru_cache
from typing import Annotated, Literal

import httpx
import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from langchain_core.rate_limiters import InMemoryRateLimiter
from pydantic import BaseModel, Field

from core.config import AGENT_TURN_TIMEOUT_SECONDS, CHAT_RATE_LIMIT_PER_MIN
from core.errors import DomainError

from . import turn

app = FastAPI(title="Twiggy Genie Agent")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
log = logging.getLogger(__name__)


@app.exception_handler(DomainError)
async def domain_error(request: Request, error: DomainError):
    """Convert a DomainError raised by shared auth dependencies into JSON."""
    return JSONResponse(status_code=error.status_code, content={"detail": {"code": error.code, "message": error.message}})


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class Chat(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    history: list[Message] = Field(default_factory=list, max_length=30)


async def stream(chat, token, user_id: str | None = None):
    """Run one agent turn in a background task and yield SSE events as they arrive."""
    import sys

    events = asyncio.Queue()
    reply_parts: list[str] = []
    recorded_tools: list[dict] = []

    def emit(kind, **fields):
        """Record streamed text/tools for persistence and enqueue the SSE event."""
        if kind == "text":
            reply_parts.append(fields.get("delta", ""))
        elif kind == "tool_call":
            recorded_tools.append({"name": fields.get("name"), "args": fields.get("args")})
        elif kind == "tool_result":
            for t in reversed(recorded_tools):
                if t["name"] == fields.get("name") and "result" not in t:
                    t["result"] = fields.get("result")
                    break
        events.put_nowait({"type": kind, **fields})

    async def produce():
        """Execute the turn inside a 60s timeout, persist chat history and emit done."""
        try:
            async with asyncio.timeout(AGENT_TURN_TIMEOUT_SECONDS):
                await turn.run_turn(chat, token, emit, user_id=user_id)
            if user_id and reply_parts and "db.store" in sys.modules:
                try:
                    from db import chat_store

                    chat_store.save_turn(
                        user_id,
                        message=chat.message,
                        label=chat.message,
                        reply="".join(reply_parts),
                        tools=recorded_tools,
                    )
                except Exception as err:
                    log.warning("Failed to persist chat turn (%s)", type(err).__name__)
        except turn.ToolFailure as error:
            emit("error", message=str(error))
        except TimeoutError:
            emit("error", message="Twiggy took too long to respond.")
        except Exception as error:
            log.warning("Genie turn failed (%s)", type(error).__name__)
            emit("error", message="Twiggy could not complete this request.")
        finally:
            emit("done")

    emit("status", stage="thinking")
    task = asyncio.create_task(produce())
    try:
        while True:
            event = await events.get()
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
            if event["type"] == "done":
                break
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


@lru_cache
def chat_limit(user_id):
    """Return the per-user 20-messages/min rate-limiter bucket."""
    bucket = InMemoryRateLimiter(
        requests_per_second=CHAT_RATE_LIMIT_PER_MIN / 60,
        max_bucket_size=CHAT_RATE_LIMIT_PER_MIN,
    )
    bucket.available_tokens = CHAT_RATE_LIMIT_PER_MIN
    return bucket


def chat_user(request: Request):
    """Standalone agent checks the Bearer with REST. The combined server calls current_user directly."""
    api_url = os.getenv("TWIGGY_API_URL", "http://127.0.0.1:8000")
    try:
        response = httpx.get(f"{api_url}/addresses", headers={"Authorization": request.headers["authorization"]},
                             timeout=5, trust_env=False)
    except httpx.RequestError:
        raise HTTPException(503, "Login service unavailable") from None
    if response.status_code == 401:
        raise HTTPException(401, "Valid Bearer token required")
    if response.status_code != 200 or not response.headers.get("X-Twiggy-User"):
        raise HTTPException(503, "Login service unavailable")
    return response.headers["X-Twiggy-User"]


@app.post("/chat")
def chat(body: Chat, auth: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())],
         user_id: str = Depends(chat_user)):
    """Authenticate, rate-limit and stream a Genie chat turn over SSE."""
    if not chat_limit(user_id).acquire(blocking=False):
        raise HTTPException(429, "Too many messages. Try again shortly.")
    return StreamingResponse(stream(body, auth.credentials, user_id=user_id), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/health")
def health():
    """Report active LLM tier (openai, gemini or fallback) and any last model error."""
    mode = "openai" if os.getenv("OPENAI_API_KEY") else "gemini" if os.getenv("GEMINI_API_KEY") else "fallback"
    body = {"status": "ok", "mode": mode}
    if turn.last_gemini_error:
        body["gemini_error"] = turn.last_gemini_error
    return body


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8002")))
