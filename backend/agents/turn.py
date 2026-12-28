"""One chat turn: Gemini when configured, otherwise the rule-based fallback."""
import asyncio
import logging
import os
import re

from core.config import GEMINI_TIMEOUT_SECONDS, OPENAI_MAX_MESSAGES_PER_USER

from . import fallback
from .gemini import run_gemini, run_llm
from .tools import cached_tools, card_result, tool_result

log = logging.getLogger(__name__)
last_gemini_error = None
_openai_usage: dict[str, int] = {}


class ToolFailure(Exception):
    pass


def _can_use_openai(user_id: str | None) -> bool:
    """Check whether a user is still within the 20-message OpenAI quota."""
    if not user_id:
        return True
    return _openai_usage.get(user_id, 0) < OPENAI_MAX_MESSAGES_PER_USER


def _record_openai_use(user_id: str | None) -> None:
    """Increment a user's completed OpenAI message counter."""
    if user_id:
        _openai_usage[user_id] = _openai_usage.get(user_id, 0) + 1


CONFIRM = re.compile(
    r"^(yes|yeah|yep|confirm|confirmed|ok|okay|place it|order it|place order|place the order|go ahead)[!. ]*$"
)
PLACE_NOW = re.compile(
    r"\b(order it|directly order|order directly|don'?t wait|do not wait|just order it)\b"
)


def _wants_place(chat) -> bool:
    """Explicit confirmation to place the current cart — handled without the LLM.

    The model loop used to stop at preview_order and lose the confirmation_id
    between turns, so "order it" re-added the dish instead of placing.
    """
    message = " ".join(chat.message.casefold().split())
    if PLACE_NOW.search(message):
        return True
    if not CONFIRM.fullmatch(message):
        return False
    asked = [m.content.casefold() for m in chat.history if m.role == "assistant"]
    return any("shall i place" in text or "place this order" in text for text in asked[-2:])


async def run_turn(chat, token, emit, user_id: str | None = None):
    """Run one chat turn through OpenAI -> Gemini -> deterministic fallback."""
    global last_gemini_error
    openai_key = os.getenv("OPENAI_API_KEY")
    gemini_key = os.getenv("GEMINI_API_KEY")
    action, args = fallback.intent(chat.message)
    tools = await cached_tools(token)
    llm_tools = list(tools.values())

    async def call(name, **args):
        """Invoke an MCP tool for the fallback agent and stream its call/result events."""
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

    if _wants_place(chat):
        try:
            preview = await call("preview_order")
        except ToolFailure as error:
            emit("text", delta=f"I couldn't place that order: {error} Add a dish first, then say \"order it\".")
            return
        total = preview["totals"]["total"]
        if preview.get("requires_high_value_confirm") and "high value" not in chat.message.casefold():
            emit("text", delta=f"This order is ₹{total:,.2f}, above ₹2,000. Reply \"confirm high value order it\" to place it.")
            return
        order = await call(
            "place_order",
            confirmation_id=preview["confirmation_id"],
            confirm_high_value=bool(preview.get("requires_high_value_confirm")),
        )
        emit("text", delta=f"Order placed! {order['id']} · ₹{order['totals']['total']:,.2f}. Track it in Orders.")
        return

    # 3-tier chain: OpenAI (first 20 messages/user) -> Gemini (free) -> deterministic fallback.
    providers = [
        *(("openai", openai_key) for _ in (1,) if openai_key and _can_use_openai(user_id)),
        *(("gemini", gemini_key) for _ in (1,) if gemini_key),
    ]
    if providers and action != "checkout":
        for provider, api_key in providers:
            text_emitted = False
            add_started = False
            preview_total = None

            def tracked(kind, **fields):
                """Forward stream events while tracking whether text or add_to_cart started."""
                nonlocal text_emitted, add_started, preview_total
                if kind == "tool_call" and fields.get("name") == "add_to_cart":
                    add_started = True
                if kind == "tool_result" and fields.get("name") == "preview_order":
                    preview_total = (fields.get("result") or {}).get("totals", {}).get("total")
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
                        _record_openai_use(user_id)
                last_gemini_error = None
                return
            except Exception as error:  # Model/quota failure falls through cleanly to the next tier.
                message = re.sub(r"(sk-|AIza|AQ\.)[\w.-]+", "[redacted]", str(error))[:300]
                last_gemini_error = {"provider": provider, "type": type(error).__name__, "message": message}
                log.warning("%s turn failed (%s): %s", provider, type(error).__name__, message)
                if preview_total is not None:
                    emit("text", delta=f"Your order preview is ₹{preview_total:,.2f}. Say \"order it\" and I will place it.")
                    return
                if add_started:
                    emit("text", delta="That dish is in your cart. Say \"order it\" and I will place the order.")
                    return
                if text_emitted:
                    emit("text", delta="I hit a snag mid-answer — please ask me again.")
                    return
                # Nothing shown yet: try next provider (Gemini), then deterministic fallback.

    history = [fallback.intent(message.content) for message in chat.history if message.role == "user"]
    emit("text", delta=await fallback.reply(call, action, args, history))
