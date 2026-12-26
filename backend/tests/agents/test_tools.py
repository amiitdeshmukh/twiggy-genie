import asyncio
import unittest
from unittest.mock import AsyncMock
from uuid import UUID

from langchain_mcp_adapters.tools import convert_mcp_tool_to_langchain_tool
from mcp.types import CallToolResult, Tool

from agents import tools as agent_tools


class AgentToolTests(unittest.IsolatedAsyncioTestCase):
    async def test_agent_owns_add_keys(self):
        client = agent_tools.mcp_client("test-token")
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
