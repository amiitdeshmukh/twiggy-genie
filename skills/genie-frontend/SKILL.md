---
name: genie-frontend
description: Develop the Genie agent and Next.js UI, including streaming and authenticated MCP integration.
---

# Genie frontend workflow

Use for the FastAPI agent, Next.js routes, sessions, chat, SSE, cards, cart or tracking. Read [STATUS](../../docs/STATUS.md), [architecture](../../ARCHITECTURE.md), [MCP contract](../../docs/contracts/mcp-tools.md), [security](../../docs/security.md), [testing](../../docs/testing-and-evals.md).

1. Inspect generated app and verify tools/results before UI integration. Add real feature files only; use Tailwind and add shadcn components when needed.
2. Keep secrets and session handling server-side. The Python agent owns the model loop. The demo shell uses local storage for its Bearer token. UI cart, address and tracking calls use the client and same-origin MCP proxy in [architecture](../../ARCHITECTURE.md#boundaries-and-flows). REST supplies demo login and order history.
3. Implement bounded streaming loop, SSE types from the [agent chat contract](../../backend/agents/README.md#chat-and-suggestion-chips). Preserve necessary conversation context, clarify ambiguity, require confirmation.
4. Keep Genie ADD keys under agent control at the MCP adapter. Render structured restaurant/dish/tool results and authoritative cart/order state. Keep card action labels separate from the messages sent to the agent. Checkout confirms the selected address through the agent and opens tracking from the MCP result. Preserve the ADD key on transport retry and stop fallback replay once the model has started an ADD. Handle interrupted submission without an automatic retry. See [architecture](../../ARCHITECTURE.md#boundaries-and-flows).
5. Validate full journey, visible tool calls, mobile layout, mutation buttons and no-bypass data flow. Update architecture/contracts if changed, testing, STATUS, AI usage and skill commands.

Agent commands from `backend`: `uv pip install -r requirements.txt pytest`, `.venv/bin/python -m agents.app`, `.venv/bin/python -m pytest -q tests/agents`.
For craving changes, edit `CRAVINGS` in `fallback.py` (also used by the Gemini prompt). Check the streamed search filters, relaxed filters on empty results and first menu against mocked MCP cards.
For the shared backend, point Next.js at the `/api` and `/agent` bases and the full `/mcp` endpoint in the [deployment runbook](../../docs/deployment.md#local-and-environment).

Commands from frontend/genie: `npm install`, `npm run dev`, `npm run lint`, `npm run build`. Use the [browser smoke flow](../../docs/testing-and-evals.md#commands) to check chat, cart, desktop and mobile checkout, and live tracking against the fallback agent.

For catalog and cart layout, check 390 and 1440 px in Chrome. Use a long restaurant name and expanded tool arguments, check the four-card preview and verify the mobile bar clears the composer. Open a dish's options sheet, add and remove a version, and apply a coupon from Offers.

Use the [responsive checkout checks](../../docs/testing-and-evals.md#commands) for login, the mobile bar, address selection and tracking. Keep ETA and step times tied to reported data.

For [connector checks](../../docs/testing-and-evals.md#commands), use both session states. Keep the token out of snippets and screenshots. Use the configured public MCP endpoint or the same-origin `/mcp-server` fallback.

Common mistakes: parsing assistant prose for totals, browser REST commerce calls, exposed keys, duplicated state, unbounded tools, claiming successful order without result. Done when supported normal path and recovery verified, mobile UI checked and docs current.
