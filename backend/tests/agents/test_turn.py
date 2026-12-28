"""Choosing between Gemini and the fallback, and surfacing tool errors."""
import os
from unittest.mock import AsyncMock, patch

from tests.agents.harness import ChatTestCase


class TurnTests(ChatTestCase):
    def test_gemini_failure_falls_back_invisibly(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), \
                patch("agents.turn.run_gemini", new=AsyncMock(side_effect=RuntimeError("model unavailable"))):
            events = self.chat("Can you orderbiryani for me?")
        self.assertNotIn("error", [event["type"] for event in events])
        self.assertEqual(self.calls[-1], ("search_restaurants", {"cuisine": "Biryani"}))
        self.assertIn("Biryani picks: Tadka", events[-2]["delta"])
        health = self.client.get("/health").json()
        self.assertEqual(health["gemini_error"]["type"], "RuntimeError")

    def test_model_timeout_after_add_does_not_replay_it(self):
        async def interrupted(chat, key, tools, emit, **_kwargs):
            emit("tool_call", name="add_to_cart", args={"dish_id": "D0123"})
            raise TimeoutError()

        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), patch("agents.turn.run_gemini", interrupted):
            events = self.chat("add D0123")
        self.assertEqual(self.calls, [])
        self.assertIn("in your cart", events[-2]["delta"])

    def test_openai_failure_falls_back_to_gemini(self):
        async def fake_gemini(chat, key, tools, emit, **_kwargs):
            emit("text", delta="Gemini backup answered.")

        with patch.dict(os.environ, {"OPENAI_API_KEY": "sk-test", "GEMINI_API_KEY": "g-test"}), \
                patch("agents.turn.run_llm", new=AsyncMock(side_effect=RuntimeError("openai 429"))), \
                patch("agents.turn.run_gemini", fake_gemini):
            events = self.chat("something sweet")
            self.assertEqual(self.client.get("/health").json()["mode"], "openai")
        self.assertEqual(events[-2]["delta"], "Gemini backup answered.")

    def test_openai_caps_at_20_messages_per_user_then_uses_gemini(self):
        from agents import turn as turn_mod

        turn_mod._openai_usage.clear()
        turn_mod._openai_usage["U001"] = 20
        openai_mock = AsyncMock()

        async def fake_gemini(chat, key, tools, emit, **_kwargs):
            emit("text", delta="Routed to Gemini after cap.")

        with patch.dict(os.environ, {"OPENAI_API_KEY": "sk-test", "GEMINI_API_KEY": "g-test"}), \
                patch("agents.turn.run_llm", openai_mock), \
                patch("agents.turn.run_gemini", fake_gemini):
            events = self.chat("something sweet")
        openai_mock.assert_not_called()
        self.assertEqual(events[-2]["delta"], "Routed to Gemini after cap.")
        turn_mod._openai_usage.clear()

    def test_tool_error(self):
        self.results["view_cart"] = "Valid Bearer token required"
        events = self.chat("Show my cart")
        self.assertEqual(events[-3]["result"], {"error": "Valid Bearer token required"})
        self.assertEqual(events[-2], {"type": "error", "message": "Valid Bearer token required"})


    def test_order_it_places_current_cart_without_llm(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), \
                patch("agents.turn.run_gemini", new=AsyncMock(side_effect=AssertionError("LLM must not run"))):
            events = self.chat("Order it I said")
        self.assertEqual([name for name, _ in self.calls], ["preview_order", "place_order"])
        self.assertEqual(self.calls[-1][1]["confirmation_id"], "CNF123")
        self.assertIn("Order placed! ORD123", events[-2]["delta"])

    def test_yes_after_preview_question_places_order(self):
        events = self.client.post(
            "/chat", headers={"Authorization": "Bearer test-token"},
            json={"message": "yes", "history": [
                {"role": "assistant", "content": "Total ₹250. Shall I place this order?"},
            ]},
        )
        self.assertEqual(events.status_code, 200)
        self.assertEqual([name for name, _ in self.calls], ["preview_order", "place_order"])

    def test_plain_yes_without_preview_does_not_place(self):
        self.chat("yes")
        self.assertNotIn("place_order", [name for name, _ in self.calls])
