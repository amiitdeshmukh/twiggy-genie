"""Chat endpoint harness: fake MCP tools that record every call."""
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from langchain_core.messages import ToolMessage

from agents import app as agent_app, tools as agent_tools
from agents.app import app


class ChatTestCase(unittest.TestCase):
    def setUp(self):
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, {"GEMINI_API_KEY": ""}).start()
        patch("agents.turn.last_gemini_error", None).start()
        agent_tools._tools_cache.clear()
        agent_app.chat_limit.cache_clear()
        app.dependency_overrides[agent_app.chat_user] = lambda: "U001"
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)
        self.calls = []
        self.results = {
            "search_restaurants": {"restaurants": [
                {"id": "R005", "name": "Tadka", "rating": 4.8, "delivery_mins": 25, "price_band": 2},
                {"id": "R006", "name": "Saffron", "rating": 4.6, "delivery_mins": 32, "price_band": 3},
            ], "total": 2},
            "get_menu": {"dishes": [{"id": "D0123", "name": "Dal Rice", "price": 200}]},
            "view_cart": {"items": [{"qty": 1}], "totals": {"total": 250}},
            "list_addresses": {"addresses": [{"id": "A001", "label": "Home", "line": "Demo Lane"}]},
            "preview_order": {"confirmation_id": "CNF123", "totals": {"total": 250}},
            "place_order": {"id": "ORD123", "totals": {"total": 250}},
            "add_to_cart": {"items": [{"id": "D0123", "name": "Dal Rice", "qty": 1}], "totals": {"total": 250}},
            "update_cart_item": {"items": [{"id": "D0123", "name": "Dal Rice", "qty": 2}], "totals": {"total": 400}},
            "remove_from_cart": {"items": [], "totals": {"total": 0}},
            "apply_coupon": {"items": [{"qty": 1}], "totals": {"total": 200}},
        }

        async def invoke(request):
            name, args = request["name"], request["args"]
            self.calls.append((name, args))
            result = self.results[name]
            if isinstance(result, list):
                result = result.pop(0)
            if isinstance(result, str):
                return ToolMessage(content=result, status="error", tool_call_id=name)
            return ToolMessage(content="", artifact={"structured_content": result}, tool_call_id=name)

        tools = [SimpleNamespace(name=name, ainvoke=invoke) for name in self.results]
        self.mcp = patch("agents.tools.MultiServerMCPClient").start()
        self.mcp.return_value.get_tools = AsyncMock(return_value=tools)

    def chat(self, message, *history):
        response = self.client.post("/chat", headers={"Authorization": "Bearer test-token"},
                                    json={"message": message, "history": [
                                        {"role": "user", "content": text} for text in history
                                    ]})
        self.assertEqual(response.status_code, 200)
        self.assertIn("text/event-stream", response.headers["content-type"])
        events = [json.loads(line.removeprefix("data: ")) for line in response.text.splitlines() if line]
        self.assertEqual(events[-1], {"type": "done"})
        return events
