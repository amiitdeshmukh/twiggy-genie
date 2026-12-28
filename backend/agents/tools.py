"""MCP client for the agent: tool schemas, per-add retry keys and result shaping."""
import hashlib
import os
import time
from uuid import uuid4

from langchain_mcp_adapters.client import MultiServerMCPClient

from core.config import AGENT_MCP_TIMEOUT_SECONDS, TOOLS_CACHE_MAX_SIZE, TOOLS_CACHE_TTL_SECONDS

_tools_cache = {}


async def cached_tools(token):
    """Tool schemas are static; listing them over MCP every turn is pure latency."""
    key = hashlib.sha256(token.encode()).hexdigest()
    hit = _tools_cache.get(key)
    if hit and hit[0] > time.monotonic():
        return hit[1]
    tools = {tool.name: tool for tool in await mcp_client(token).get_tools()}
    if len(_tools_cache) > TOOLS_CACHE_MAX_SIZE:
        _tools_cache.clear()
    _tools_cache[key] = (time.monotonic() + TOOLS_CACHE_TTL_SECONDS, tools)
    return tools


async def assign_add_key(request, handler):
    """MCP interceptor that injects a fresh UUIDv4 idempotency_key on every add_to_cart."""
    if request.name == "add_to_cart":
        request = request.override(args={**request.args, "idempotency_key": str(uuid4())})
    return await handler(request)


def mcp_client(token):
    """Create a Streamable HTTP MultiServerMCPClient scoped to the caller's token."""
    return MultiServerMCPClient({"twiggy": {
        "transport": "streamable_http",
        "timeout": AGENT_MCP_TIMEOUT_SECONDS,
        "sse_read_timeout": AGENT_MCP_TIMEOUT_SECONDS,
        "url": os.getenv("TWIGGY_MCP_URL", "http://127.0.0.1:8001/mcp"),
        "headers": {"Authorization": f"Bearer {token}"},
    }}, tool_interceptors=[assign_add_key])


def tool_result(output):
    """Extract structured_content or a bounded error message from an MCP ToolMessage."""
    if output.status == "error":
        return {"error": str(output.text)[:500] or "MCP tool failed."}
    return (output.artifact or {}).get("structured_content") or {}


def card_result(result):
    """Cap top-level result lists at 30 entries before streaming to the UI."""
    return {key: value[:30] if isinstance(value, list) else value for key, value in result.items()}
