from unittest.mock import patch

from agents import app as agent_app
from agents.app import app
from tests.agents.harness import ChatTestCase


class ChatEndpointTests(ChatTestCase):
    def test_chat_rejects_unknown_token_before_stream(self):
        app.dependency_overrides.clear()
        with patch("agents.app.httpx.get") as get:
            get.return_value.status_code = 401
            response = self.client.post("/chat", headers={"Authorization": "Bearer invalid"},
                                        json={"message": "show menu"})
            self.assertEqual(response.status_code, 401)
            self.mcp.assert_not_called()

    def test_chat_limits_before_tools(self):
        agent_app.chat_limit("U001").available_tokens = 0
        response = self.client.post("/chat", headers={"Authorization": "Bearer other-session",
                                    "X-Forwarded-For": "192.0.2.7"}, json={"message": "show menu"})
        self.assertEqual(response.status_code, 429)
        self.mcp.assert_not_called()
        app.dependency_overrides[agent_app.chat_user] = lambda: "U002"
        self.chat("show my cart")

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
