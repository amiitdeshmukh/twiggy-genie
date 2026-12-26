"""One chat turn: Gemini when configured, otherwise the rule-based fallback."""
import asyncio
import logging
import os
import re

from core.config import GEMINI_TIMEOUT_SECONDS

from . import fallback
from .gemini import run_gemini, run_llm
from .tools import cached_tools, card_result, tool_result

log = logging.getLogger(__name__)
last_gemini_error = None


class ToolFailure(Exception):
    pass


async def run_turn(chat, token, emit, user_id: str | None = None):
    global last_gemini_error
    openai_key = os.getenv("OPENAI_API_KEY")
    gemini_key = os.getenv("GEMINI_API_KEY")
    action, args = fallback.intent(chat.message)
    tools = await cached_tools(token)
    llm_tools = [tool for name, tool in tools.items() if name != "place_order"]

    # 3-tier chain: OpenAI (gpt-4o-mini) -> Gemini (gemini-3.5-flash-lite) -> deterministic fallback.
    providers = [
        *(("openai", openai_key) for _ in (1,) if openai_key),
        *(("gemini", gemini_key) for _ in (1,) if gemini_key),
    ]
    if providers and action != "checkout":
        for provider, api_key in providers:
            text_emitted = False
            add_started = False

            def tracked(kind, **fields):
                nonlocal text_emitted, add_started
                if kind == "tool_call" and fields.get("name") == "add_to_cart":
                    add_started = True
                if kind == "text":
                    text_emitted = True
                emit(kind, **fields)

            try:
                async with asyncio.timeout(GEMINI_TIMEOUT_SECONDS):
                    kwargs = {"user_id": user_id} if user_id else {}
                    if provider == "gemini":
                        await run_gemini(chat, api_key, llm_tools, tracked, **kwargs)
                    else:
                        await run_llm(chat, api_key, llm_tools, tracked, provider=provider, **kwargs)
                last_gemini_error = None
                return
            except Exception as error:  # Model/quota failure falls through cleanly to the next tier.
                message = re.sub(r"(sk-|AIza|AQ\.)[\w.-]+", "[redacted]", str(error))[:300]
                last_gemini_error = {"provider": provider, "type": type(error).__name__, "message": message}
                log.warning("%s turn failed (%s): %s", provider, type(error).__name__, message)
                if add_started:
                    emit("text", delta="Please check your cart before adding that dish again.")
                    return
                if text_emitted:
                    emit("text", delta="I hit a snag mid-answer — please ask me again.")
                    return
                # Nothing shown yet: try next provider (Gemini), then deterministic fallback.

    async def call(name, **args):
        emit("tool_call", name=name, args=args)
        try:
            output = await tools[name].ainvoke({"type": "tool_call", "id": name, "name": name, "args": args})
            result = tool_result(output)
        except Exception:
            emit("tool_result", name=name, result={"error": "MCP tool unavailable."})
            raise
        emit("tool_result", name=name, result=card_result(result))
        if "error" in result:
            raise ToolFailure(result["error"])
        return result

    history = [fallback.intent(message.content) for message in chat.history if message.role == "user"]
    emit("text", delta=await fallback.reply(call, action, args, history))
