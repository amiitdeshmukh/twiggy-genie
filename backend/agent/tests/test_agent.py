import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
from langchain_core.messages import ToolMessage

from fallback import intent
from main import app


class AgentTests(unittest.TestCase):
    def setUp(self):
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, {"GEMINI_API_KEY": ""}).start()
        self.client = TestClient(app)
        self.calls = []
        self.results = {
            "search_restaurants": {"restaurants": [{"id": "R005", "name": "Tadka"}], "total": 1},
            "get_menu": {"dishes": [{"id": "D0123", "name": "Dal Rice", "price": 200}]},
            "view_cart": {"items": [{"qty": 1}], "totals": {"total": 250}},
            "list_addresses": {"addresses": [{"id": "A001", "label": "Home", "line": "Demo Lane"}]},
            "place_order": {"id": "ORD123", "totals": {"total": 250}},
            "add_to_cart": {"items": [{"id": "D0123", "name": "Dal Rice", "qty": 1}], "totals": {"total": 250}},
        }

        async def invoke(request):
            name, args = request["name"], request["args"]
            self.calls.append((name, args))
            result = self.results[name]
            if isinstance(result, str):
                return ToolMessage(content=result, status="error", tool_call_id=name)
            return ToolMessage(content="", artifact={"structured_content": result}, tool_call_id=name)

        tools = [SimpleNamespace(name=name, ainvoke=invoke) for name in self.results]
        self.mcp = patch("main.MultiServerMCPClient").start()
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

    def test_intents(self):
        for message, expected in [
            ("Find veg biryani in Pune rated 4.5+",
             ("search_restaurants", {"q": "pune", "cuisine": "biryani", "veg": True, "rating": 4.5})),
            ("Menu of R005", ("get_menu", {"restaurant_id": "R005"})),
            ("Show menu of The Curry Cart (R005)", ("get_menu", {"restaurant_id": "R005", "name": "The Curry Cart"})),
            ("Show my cart", ("view_cart", {})),
            ("Apply TWIGGY50", ("apply_coupon", {"code": "TWIGGY50"})),
            ("Show addresses", ("list_addresses", {})),
            ("Track ORD123", ("track_order", {"order_id": "ORD123"})),
        ]:
            with self.subTest(message=message):
                self.assertEqual(intent(message), expected)

    def test_sse_shape_and_request_auth(self):
        events = self.chat("find biryani restaurants")
        self.assertEqual(events[:2], [
            {"type": "tool_call", "name": "search_restaurants", "args": {"cuisine": "biryani"}},
            {"type": "tool_result", "name": "search_restaurants", "result": self.results["search_restaurants"]},
        ])
        self.assertEqual(events[2]["type"], "text")
        self.assertNotIn("R005", events[2]["delta"])
        self.assertEqual(self.mcp.call_args.args[0]["twiggy"]["headers"], {"Authorization": "Bearer test-token"})
        self.assertEqual(self.client.get("/health").json(), {"status": "ok", "mode": "fallback"})
        self.assertEqual(self.client.post("/chat", json={"message": "cart"}).status_code, 401)

    def test_menu_context_and_exact_dish_add(self):
        events = self.chat("show menu", "find biryani in Pune")
        self.assertEqual(self.calls[-1], ("get_menu", {"restaurant_id": "R005"}))
        self.assertEqual(events[-2]["delta"], "Here’s the menu at Tadka — tap Add on anything you like.")
        self.chat("add Dal Rice", "find biryani in Pune", "show menu")
        self.assertEqual(self.calls[-2:], [
            ("get_menu", {"restaurant_id": "R005", "q": "dal rice"}), ("add_to_cart", {"dish_id": "D0123"}),
        ])
        self.chat("Add first dish", "Menu of R005")
        self.assertEqual(self.calls[-2:], [
            ("get_menu", {"restaurant_id": "R005"}), ("add_to_cart", {"dish_id": "D0123"}),
        ])
        events = self.chat("Add dish D0123")
        self.assertEqual(self.calls[-1], ("add_to_cart", {"dish_id": "D0123"}))
        self.assertEqual(events[-2]["delta"], "Added Dal Rice. Your cart total is ₹250.00.")

    def test_order_requires_confirmation(self):
        command = "Place order to my first address"
        self.chat(command)
        self.chat("Don't confirm place order to my first address")
        self.assertEqual([name for name, _ in self.calls], ["list_addresses", "view_cart"] * 2)
        self.chat("Confirm", command)
        self.assertEqual(self.calls[-1], ("place_order", {"address_id": "A001"}))

    def test_high_total_requires_second_confirmation(self):
        self.results["view_cart"]["totals"]["total"] = 2001
        command = "Confirm place order to my first address"
        events = self.chat(command)
        self.assertEqual(self.calls[-1][0], "view_cart")
        self.assertIn("confirm high-value", events[-2]["delta"])
        self.chat("Confirm high-value place order to my first address", command)
        self.assertEqual(self.calls[-1][0], "place_order")

    def test_selected_address_checkout(self):
        self.results["list_addresses"]["addresses"].append({"id": "A002", "label": "Work", "line": "Second Lane"})
        self.chat("Place order to address A002")
        self.chat("Confirm place order to address A003")
        self.assertNotIn("place_order", [name for name, _ in self.calls])
        self.chat("Confirm place order to address A002")
        self.assertEqual(self.calls[-1], ("place_order", {"address_id": "A002"}))
        self.results["view_cart"]["totals"]["total"] = 2001
        self.chat("Confirm high-value place order to address A002", "Confirm place order to address A001")
        self.assertEqual(self.calls[-1][0], "view_cart")
        self.chat("Confirm high-value place order to address A002", "Confirm place order to address A002")
        self.assertEqual(self.calls[-1], ("place_order", {"address_id": "A002"}))

    def test_tool_error(self):
        self.results["view_cart"] = "Valid Bearer token required"
        events = self.chat("Show my cart")
        self.assertEqual(events[-3]["result"], {"error": "Valid Bearer token required"})
        self.assertEqual(events[-2], {"type": "error", "message": "Valid Bearer token required"})
