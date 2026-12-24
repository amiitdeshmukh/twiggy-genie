---
name: genie-frontend
description: Develop Genie Next.js UI, streaming LLM loop and authenticated MCP integration.
---

# Genie frontend workflow

Use for Next.js routes, sessions, chat, SSE, cards, cart or tracking. Read [STATUS](../../docs/STATUS.md), [architecture](../../ARCHITECTURE.md), [MCP contract](../../docs/contracts/mcp-tools.md), [security](../../docs/security.md), [testing](../../docs/testing-and-evals.md).

1. Inspect generated app and verify tools/results before UI integration. Add real feature files only; use Tailwind and add shadcn components when needed.
2. Keep secrets, session handling, model loop and MCP client in server-only modules. Auth route may reach verified REST login; all commerce traverses MCP including card actions.
3. Implement bounded streaming loop, correlation IDs and shared SSE types per architecture. Preserve necessary conversation context, clarify ambiguity, require confirmation.
4. Render structured restaurant/dish/tool results and authoritative cart/order state; handle errors and interrupted streams. Responsive UI.
5. Validate full journey, visible tool calls, mobile layout, mutation buttons and no-bypass data flow. Update architecture/contracts if changed, testing, STATUS, AI usage and skill commands.

Commands from frontend/genie: `pnpm install`, `pnpm dev`, `pnpm lint`, `pnpm build`. Add Playwright journey when implemented; run its documented command then.

Common mistakes: parsing assistant prose for totals, browser REST commerce calls, exposed keys, duplicated state, unbounded tools, claiming successful order without result. Done when supported normal path and recovery verified, mobile UI checked and docs current.
