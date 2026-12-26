import json
from contextlib import asynccontextmanager
from functools import partial
from unittest.mock import patch

import httpx
import pytest
from httpx import AsyncClient
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from mcp.shared.memory import create_connected_server_and_client_session

from mcp_server.server import AUTH_HELP, mcp


@pytest.fixture
def mock_api(monkeypatch):
    def install(handler):
        monkeypatch.setattr(httpx, "AsyncClient", partial(AsyncClient, transport=httpx.MockTransport(handler)))
    return install


@asynccontextmanager
async def http_session(api_client=None):
    # Standalone transport tests mock REST without a DB, so bypass HTTP-level OAuth middleware here.
    with patch.object(mcp, "_session_manager", None), patch.object(mcp, "_token_verifier", None):
        app = mcp.streamable_http_app()
        async with app.router.lifespan_context(app):
            app.state.api_client = api_client
            async with AsyncClient(transport=httpx.ASGITransport(app=app)) as http:
                http.headers["Authorization"] = "Bearer demo-test-token"
                async with streamable_http_client("http://127.0.0.1:8001/mcp", http_client=http) as streams:
                    async with ClientSession(*streams[:2]) as client:
                        await client.initialize()
                        yield client, http


@pytest.mark.anyio
async def test_registry():
    async with create_connected_server_and_client_session(mcp) as client:
        tools = (await client.list_tools()).tools
        assert {tool.name for tool in tools} == {
            "search_restaurants", "get_menu", "add_to_cart", "view_cart",
            "update_cart_item", "remove_from_cart", "apply_coupon", "list_addresses",
            "preview_order", "place_order", "track_order", "cancel_order",
        }
        assert len(tools) == 12
        search = next(tool for tool in tools if tool.name == "search_restaurants")
        assert set(search.inputSchema["properties"]) == {
            "q", "cuisine", "veg", "rating", "max_delivery_mins", "max_price", "sort", "limit",
        }
        assert all(tool.outputSchema["type"] == "object" for tool in tools)
        hints = {tool.name: tool.annotations for tool in tools}
        assert all(h.title and h.openWorldHint is False for h in hints.values())
        assert {name for name, h in hints.items() if h.readOnlyHint} == {
            "search_restaurants", "get_menu", "view_cart", "list_addresses", "preview_order", "track_order",
        }
        assert {name for name, h in hints.items() if h.destructiveHint} == {
            "update_cart_item", "remove_from_cart", "place_order", "cancel_order",
        }


@pytest.mark.anyio
async def test_search_and_menu(mock_api):
    def handler(request):
        assert "Authorization" not in request.headers
        if request.url.path == "/restaurants":
            assert request.url.params["q"] == "Mumbai"
            assert request.url.params["veg"] == "false"
            assert request.url.params["limit"] == "8"
            return httpx.Response(200, json={"restaurants": [{"id": "R001", "lat": 19}], "total": 12})
        assert request.url.path == "/restaurants/R001/menu"
        assert request.url.params["limit"] == "20"
        assert request.url.params["category"] == "Mains"
        return httpx.Response(200, json={
            "restaurant_id": "R001", "dishes": [{"id": "D0001", "allergens": ["dairy"]}], "total": 1,
        })

    mock_api(handler)
    async with create_connected_server_and_client_session(mcp) as client:
        search = await client.call_tool("search_restaurants", {"q": "Mumbai", "veg": False})
        assert search.structuredContent == {"restaurants": [{"id": "R001"}], "total": 12}
        menu = await client.call_tool("get_menu", {"restaurant_id": "R001", "category": "Mains"})
        assert menu.structuredContent == {
            "restaurant_id": "R001", "dishes": [{"id": "D0001", "allergens": ["dairy"]}], "total": 1,
        }


@pytest.mark.anyio
async def test_auth_is_required():
    async with create_connected_server_and_client_session(mcp) as client:
        result = await client.call_tool("view_cart")
        assert result.isError
        assert AUTH_HELP in result.content[0].text


@pytest.mark.anyio
async def test_cart_flow_and_request_scoped_auth(mock_api):
    steps = [
        ("POST", "/cart/items", {"dish_id": "D0001", "qty": 1}, 1),
        ("GET", "/cart", None, 1),
        ("PATCH", "/cart/items/D0001", {"qty": 2}, 2),
        ("DELETE", "/cart/items/D0001", None, 0),
    ]

    def handler(request):
        if request.headers["Authorization"] == "Bearer invalid":
            return httpx.Response(401, json={
                "error": {"code": "unauthorized", "message": "Valid Bearer token required"},
            })
        assert request.headers["Authorization"] == "Bearer demo-test-token"
        method, path, body, qty = steps.pop(0)
        assert (request.method, request.url.path) == (method, path)
        assert (json.loads(request.content) if request.content else None) == body
        return httpx.Response(200, json={"items": [{"id": "D0001", "qty": qty}] if qty else [], "totals": {}})

    mock_api(handler)
    async with http_session() as (client, http):
        http.headers["Authorization"] = "Bearer invalid"
        result = await client.call_tool("view_cart")
        assert result.isError
        assert "Valid Bearer token required" in result.content[0].text
        http.headers["Authorization"] = "Bearer demo-test-token"

        for tool, args, qty in (
            ("add_to_cart", {"dish_id": "D0001"}, 1),
            ("view_cart", {}, 1),
            ("update_cart_item", {"item_id": "D0001", "qty": 2}, 2),
            ("remove_from_cart", {"item_id": "D0001"}, 0),
        ):
            result = await client.call_tool(tool, args)
            assert not result.isError
            assert result.structuredContent["items"] == ([{"id": "D0001", "qty": qty}] if qty else [])
        del http.headers["Authorization"]
        result = await client.call_tool("view_cart")
        assert result.isError
        assert AUTH_HELP in result.content[0].text
    assert not steps


@pytest.mark.anyio
async def test_add_schema_and_retry_key_forwarding(mock_api):
    args = {"dish_id": "D0001", "qty": 1, "idempotency_key": "1234-5678-9012-3456"}
    requests = []

    def handler(request):
        requests.append(json.loads(request.content))
        assert request.extensions["timeout"]["read"] == 20
        if len(requests) == 1:
            raise httpx.ReadTimeout("response lost")
        return httpx.Response(200, json={"items": [{"qty": 1}]})

    mock_api(handler)
    async with http_session() as (client, _):
        add = next(tool for tool in (await client.list_tools()).tools if tool.name == "add_to_cart")
        assert "idempotency_key" in add.inputSchema["properties"]
        assert "idempotency_key" not in add.inputSchema["required"]
        failure = await client.call_tool("add_to_cart", args)
        assert failure.isError and "unavailable" in failure.content[0].text
        assert requests == [args]
        retry = await client.call_tool("add_to_cart", args)
        assert retry.structuredContent == {"items": [{"qty": 1}]}
        assert requests == [args, args]


@pytest.mark.anyio
async def test_tracking_reuses_client_and_rechecks_auth():
    def handler(request):
        if request.headers["Authorization"] != "Bearer demo-test-token":
            return httpx.Response(401, json={"error": {"message": "Valid Bearer token required"}})
        return httpx.Response(200, json={"status": next(stages)})

    stages = iter(["PLACED", "CONFIRMED"])
    async with AsyncClient(base_url="http://localhost", transport=httpx.MockTransport(handler)) as pool:
        async with http_session(pool) as (client, http):
            for expected in ("PLACED", "CONFIRMED"):
                result = await client.call_tool("track_order", {"order_id": "ORD1"})
                assert result.structuredContent == {"status": expected}
            http.headers["Authorization"] = "Bearer invalid"
            result = await client.call_tool("track_order", {"order_id": "ORD1"})
            assert result.isError and "Valid Bearer token required" in result.content[0].text
