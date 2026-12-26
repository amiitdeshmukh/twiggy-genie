import asyncio
import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from uuid import UUID

from fastapi.testclient import TestClient
from langchain_core.messages import ToolMessage
from langchain_mcp_adapters.tools import convert_mcp_tool_to_langchain_tool
from mcp.types import CallToolResult, Tool

from fallback import intent
import main
from main import app


class AgentToolTests(unittest.IsolatedAsyncioTestCase):
    async def test_agent_owns_add_keys(self):
        client = main.mcp_client("test-token")
        session = AsyncMock()
        session.call_tool.return_value = CallToolResult(content=[])
        schema = Tool(name="add_to_cart", inputSchema={"type": "object", "properties": {
            "dish_id": {"type": "string"}, "idempotency_key": {"type": "string"},
        }})
        tool = convert_mcp_tool_to_langchain_tool(session, schema, tool_interceptors=client.tool_interceptors)
        args = {"dish_id": "D0123", "idempotency_key": "model-choice"}
        await asyncio.gather(tool.ainvoke(args), tool.ainvoke(args), tool.ainvoke({"dish_id": "D0123"}))
        calls = [call.args[1] for call in session.call_tool.await_args_list]
        self.assertEqual(len(calls), 3)
        self.assertTrue(all(call["dish_id"] == "D0123" for call in calls))
        keys = {UUID(call["idempotency_key"]) for call in calls}
        self.assertEqual(len(keys), 3)
        self.assertTrue(all(key.version == 4 for key in keys))
        self.assertEqual(args["idempotency_key"], "model-choice")


class AgentTests(unittest.TestCase):
    def setUp(self):
        self.addCleanup(patch.stopall)
        patch.dict(os.environ, {"GEMINI_API_KEY": ""}).start()
        patch("main.last_gemini_error", None).start()
        main._tools_cache.clear()
        main.chat_limit.cache_clear()
        app.dependency_overrides[main.chat_user] = lambda: "U001"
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
            "place_order": {"id": "ORD123", "totals": {"total": 250}},
            "add_to_cart": {"items": [{"id": "D0123", "name": "Dal Rice", "qty": 1}], "totals": {"total": 250}},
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
        self.mcp = patch("main.MultiServerMCPClient").start()
        self.mcp.return_value.get_tools = AsyncMock(return_value=tools)

    def test_chat_rejects_unknown_token_before_stream(self):
        app.dependency_overrides.clear()
        with patch("main.httpx.get") as get:
            get.return_value.status_code = 401
            response = self.client.post("/chat", headers={"Authorization": "Bearer invalid"},
                                        json={"message": "show menu"})
            self.assertEqual(response.status_code, 401)
            self.mcp.assert_not_called()

    def test_chat_limits_before_tools(self):
        main.chat_limit("U001").available_tokens = 0
        response = self.client.post("/chat", headers={"Authorization": "Bearer other-session",
                                    "X-Forwarded-For": "192.0.2.7"}, json={"message": "show menu"})
        self.assertEqual(response.status_code, 429)
        self.mcp.assert_not_called()
        app.dependency_overrides[main.chat_user] = lambda: "U002"
        self.chat("show my cart")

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
             ("search_restaurants", {"q": "pune", "cuisine": "Biryani", "veg": True, "rating": 4.5})),
            ("Menu of R005", ("get_menu", {"restaurant_id": "R005"})),
            ("Show menu of The Curry Cart (R005)", ("get_menu", {"restaurant_id": "R005", "name": "The Curry Cart"})),
            ("Show my cart", ("view_cart", {})),
            ("Apply TWIGGY50", ("apply_coupon", {"code": "TWIGGY50"})),
            ("Show addresses", ("list_addresses", {})),
            ("Track ORD123", ("track_order", {"order_id": "ORD123"})),
        ]:
            with self.subTest(message=message):
                self.assertEqual(intent(message), expected)

    def test_cravings(self):
        for message, cuisine in [
            ("find something sweet", "Desserts"), ("I want something sweet", "Desserts"),
            ("dessert please", "Desserts"), ("something spicy", "North Indian"),
            ("healthy lunch", "Healthy"), ("spicy biryani", "Biryani"),
            ("meetha", "Desserts"), ("breakfast", "South Indian"), ("momos", "Chinese"),
            ("fish", "Seafood"), ("chaat", "Street Food"),
        ]:
            with self.subTest(message=message):
                events = self.chat(message)
                self.assertEqual(self.calls[-1], ("search_restaurants", {"cuisine": cuisine}))
                self.assertIn("picks: Tadka (4.8★, 25 min, ₹₹) and Saffron (4.6★, 32 min, ₹₹₹). "
                              "Tap a place to open its menu, or say “open it”.", events[-2]["delta"])

    def test_search_filters_and_filler(self):
        self.assertEqual(intent("show me Tadka please"), ("name", {"name": "tadka"}))
        for message, args in [
            ("something sweet in Pune", {"q": "pune", "cuisine": "Desserts"}),
            ("cheap veg biryani", {"veg": True, "cuisine": "Biryani", "sort": "price_low"}),
            ("quick delivery non-veg", {"sort": "delivery_time", "max_delivery_mins": 35}),
            ("pure veg under ₹300", {"veg": True, "budget": 300}),
        ]:
            with self.subTest(message=message):
                self.assertEqual(intent(message), ("search_restaurants", args))

    def test_missing_food(self):
        for food in ("pizza", "burger"):
            events = self.chat(f"{food} please")
            self.assertEqual(self.calls[-1], ("search_restaurants", {"cuisine": "Street Food"}))
            self.assertIn(f"No {food} in the Twiggy catalog yet — closest good options below. "
                          "Street Food picks: Tadka", events[-2]["delta"])

    def test_broaden_empty_search(self):
        self.results["search_restaurants"] = [{"restaurants": []}] * 2 + [self.results["search_restaurants"]]
        events = self.chat("veg dessert in Pune")
        self.assertEqual([args for _, args in self.calls], [
            {"q": "pune", "cuisine": "Desserts", "veg": True},
            {"cuisine": "Desserts", "veg": True}, {"veg": True},
        ])
        self.assertNotIn("dropping", events[-2]["delta"])
        self.assertIn("No Desserts places match right now — closest good options: "
                      "Closest picks: Tadka", events[-2]["delta"])

    def test_retry_stops_at_first_match_and_keeps_menu_context(self):
        match = {"restaurants": self.results["search_restaurants"]["restaurants"][:1]}
        self.results["search_restaurants"] = [{"restaurants": []}, match] * 2
        events = self.chat("something sweet in Pune")
        self.assertEqual(len(self.calls), 2)
        self.assertIn("Nothing matching in Pune, so here are the best options overall. "
                      "Dessert picks: Tadka", events[-2]["delta"])
        self.chat("show menu", "something sweet in Pune")
        self.assertEqual(self.calls[-1], ("get_menu", {"restaurant_id": "R005"}))

    def test_sse_shape_and_request_auth(self):
        events = self.chat("find biryani restaurants")
        self.assertEqual(events[0], {"type": "status", "stage": "thinking"})
        self.assertEqual(events[1:3], [
            {"type": "tool_call", "name": "search_restaurants", "args": {"cuisine": "Biryani"}},
            {"type": "tool_result", "name": "search_restaurants", "result": self.results["search_restaurants"]},
        ])
        self.assertEqual(events[3]["type"], "text")
        self.assertNotIn("R005", events[3]["delta"])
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
        self.assertIn("confirm high value", events[-2]["delta"])
        self.chat("Confirm high value place order to my first address", command)
        self.assertEqual(self.calls[-1][0], "place_order")

    def test_selected_address_checkout(self):
        self.results["list_addresses"]["addresses"].append({"id": "A002", "label": "Work", "line": "Second Lane"})
        self.chat("Place order to address A002")
        self.chat("Confirm place order to address A003")
        self.assertNotIn("place_order", [name for name, _ in self.calls])
        self.chat("Confirm place order to address A002")
        self.assertEqual(self.calls[-1], ("place_order", {"address_id": "A002"}))
        self.results["view_cart"]["totals"]["total"] = 2001
        self.chat("Confirm high value place order to address A002", "Confirm place order to address A001")
        self.assertEqual(self.calls[-1][0], "view_cart")
        self.chat("Confirm high value place order to address A002", "Confirm place order to address A002")
        self.assertEqual(self.calls[-1], ("place_order", {"address_id": "A002"}))


    def test_messy_typing_and_constraints(self):
        for message, args in [
            ("Can you orderbiryani for me?", {"cuisine": "Biryani"}),
            ("order biryani for me", {"cuisine": "Biryani"}),
            ("biriyani pls", {"cuisine": "Biryani"}),
            ("biryani under 300", {"cuisine": "Biryani", "budget": 300}),
            ("veg dinner for 2", {"cuisine": "North Indian", "veg": True, "meal": "dinner", "people": 2}),
            ("spicy chinese", {"cuisine": "Chinese"}),
            ("healthy lunch under 250", {"cuisine": "Healthy", "budget": 250}),
        ]:
            with self.subTest(message=message):
                self.assertEqual(intent(message), ("search_restaurants", args))

    def test_budget_checked_against_menu_prices(self):
        self.results["get_menu"] = {"dishes": [{"id": "D1", "name": "Chicken Biryani", "price": 249}]}
        events = self.chat("biryani under 300")
        self.assertIn("Chicken Biryani ₹249", events[-2]["delta"])
        self.results["get_menu"] = {"dishes": [{"id": "D1", "name": "Chicken Biryani", "price": 450}]}
        events = self.chat("biryani under 300")
        self.assertIn("Nothing under ₹300 — cheapest I found is ₹450", events[-2]["delta"])

    def test_veg_dinner_for_two_answer(self):
        events = self.chat("veg dinner for 2")
        self.assertEqual(self.calls[-1], ("search_restaurants",
                                          {"cuisine": "North Indian", "veg": True}))
        self.assertIn("Veg dinner picks: Tadka", events[-2]["delta"])
        self.assertIn("Good for 2", events[-2]["delta"])

    def test_nonsense_and_followups(self):
        self.results["search_restaurants"] = {"restaurants": [], "total": 0}
        events = self.chat("asdf qwer")
        self.assertIn("couldn’t find “asdf qwer”", events[-2]["delta"])
        self.results["search_restaurants"] = {"restaurants": [
            {"id": "R005", "name": "Tadka", "rating": 4.8, "delivery_mins": 25, "price_band": 2},
        ], "total": 1}
        self.chat("yes", "find biryani")
        self.assertEqual(self.calls[-1], ("get_menu", {"restaurant_id": "R005"}))
        events = self.chat("track my order")
        self.assertIn("Orders below", events[-2]["delta"])

    def test_mood_and_vague_get_comfort_picks(self):
        for message in ["Hi i am unhappy and want to order something!",
                        "surprise me", "I had a long day"]:
            with self.subTest(message=message):
                events = self.chat(message)
                self.assertEqual(self.calls[-1], ("search_restaurants",
                                                  {"cuisine": "North Indian"}))
                self.assertIn("Comfort picks: Tadka", events[-2]["delta"])
                self.assertNotIn("couldn’t find", events[-2]["delta"])

    def test_coupon_error_is_human(self):
        self.results["apply_coupon"] = "Error executing tool apply_coupon: Coupon already used"
        events = self.chat("apply TWIGGY50")
        self.assertIn("TWIGGY50 is already used on this account", events[-2]["delta"])
        self.assertNotIn("Error executing tool", events[-2]["delta"])

    def test_gemini_failure_falls_back_invisibly(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), \
                patch("main.gemini", new=AsyncMock(side_effect=RuntimeError("model unavailable"))):
            events = self.chat("Can you orderbiryani for me?")
        self.assertNotIn("error", [event["type"] for event in events])
        self.assertEqual(self.calls[-1], ("search_restaurants", {"cuisine": "Biryani"}))
        self.assertIn("Biryani picks: Tadka", events[-2]["delta"])
        health = self.client.get("/health").json()
        self.assertEqual(health["gemini_error"]["type"], "RuntimeError")

    def test_model_timeout_after_add_does_not_replay_it(self):
        async def interrupted(chat, key, tools, emit):
            emit("tool_call", name="add_to_cart", args={"dish_id": "D0123"})
            raise TimeoutError()

        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), patch("main.gemini", interrupted):
            events = self.chat("add D0123")
        self.assertEqual(self.calls, [])
        self.assertIn("check your cart", events[-2]["delta"])

    def test_tool_error(self):
        self.results["view_cart"] = "Valid Bearer token required"
        events = self.chat("Show my cart")
        self.assertEqual(events[-3]["result"], {"error": "Valid Bearer token required"})
        self.assertEqual(events[-2], {"type": "error", "message": "Valid Bearer token required"})
