# Project status — 24 December 2026 IST

Target Saturday 26 Dec evening submission; Sunday 27 Dec contingency before 23:59 IST deadline. Authenticated MCP, the Genie agent fallback and the Genie sign-in and cart slice passed locally. Chat integration, checkout UI and application deployment are pending.

## Restaurant read API

The API loads 120 restaurants and 3,000 dishes locally, or 24 sample restaurants and 192 dishes if either dataset file is absent. The [read endpoints](contracts/rest-api.md#implemented-read-endpoints) and unknown-ID response passed a local Uvicorn HTTP smoke test. All five pytest tests passed with and without the dataset. The public assignment page did not expose a readable specification, so the read API follows Amit's supplied interface. Deployment verification is pending.

The [orders and tracking endpoints](contracts/rest-api.md#implemented-orders-and-tracking) follow Amit's supplied interface. All 29 API tests passed with isolated SQLite. A Neon smoke passed login, add, TWIGGY50, checkout, list and tracking. A fresh store load from Neon confirmed the order, an empty cart and a 409 for coupon reuse. Demo order `ORD3A6861014964` was retained. Application deployment and deployed restart verification are pending.

Hosted Neon PostgreSQL is the only runtime database. SQLite is for tests. See [decisions](decisions.md) for the approved future Genie stack.

| Item | State |
|---|---|
| Workspace | ~/VSCode/Twiggy; path change reported by Muse and current directory directly verified |
| Dataset | ZIP/extracted files present; 120 restaurants, 3000 dishes, 40 intents; original hashes verified during scaffold |
| Docs and skills | 17 initially empty files created, now filled with project knowledge |
| Frontend | Next.js sign-in, responsive Genie shell, draft suggestions and live cart controls |
| API | Restaurant reads, menu, demo login, owned addresses, cart, coupons, orders and tracking covered by the API suite |
| MCP | Ten FastMCP tools at `/mcp`, with request-scoped Bearer forwarding to REST |
| Database | Neon checkout and store reload verified using gitignored `.env` |
| Agent | FastAPI chat SSE with LangGraph/Gemini and deterministic MCP fallback |
| Dependencies/runtime | API, MCP and agent runtimes verified in local virtual environments |
| Git | Local repository and scaffold commits present |
| Deployment | Pending, no live URLs or evaluator credentials |
| Features/evals | Genie shell and cart controls, agent search and menu verified locally. Streaming UI, checkout journey and intent evals pending. |

## Blockers and next steps

1. Verify official REST/MCP contracts and auth, pricing, category/description, ETA and tracking unknowns from brief. Confirm dataset redistribution rights.
2. Confirm model budget, deployment accounts and evaluator accounts/addresses.
3. Keep the dataset out of Git and verify the submission repository's public visibility.
4. Validate deployed health and authenticated MCP connectivity with external client early; OAuth if required.
5. Implement in vertical slices, then complete evaluation, security, production smoke and walkthrough rehearsal.

| Day | Target gate |
|---|---|
| Tue 22 | Contracts, auth/connectivity validation and initial slice |
| Wed 23 | Tested commerce API |
| Thu 24 | MCP and Genie end-to-end |
| Fri 25 | UI/mobile, security, evaluations; accommodate client commitments |
| Sat 26 | Freeze, final live verification, submit evening |
| Sun 27 | Contingency and walkthrough prep |

Walkthrough timing varies between supplied sources; verify invite deadline and completion window. Personal client hours and first DSA report unknown, but keep hackathon schedule focused.

**Standing maintenance rule:** update this file, relevant project docs/skills and AI usage in the same authorized change as any behavior, contract, architecture, deployment, feature flag, security, testing or progress change. Record last verified flow and real blockers; no stale docs. See [AGENTS](../AGENTS.md).

## MCP verification

Four MCP tests and all 29 REST regression tests passed. A Python SDK client connected over TCP to `http://127.0.0.1:8001/mcp` using a token from a successful REST demo login with isolated SQLite. It discovered 10 tools. `search_restaurants(q="Bengaluru")` returned 8 of 20 matches and `view_cart()` returned an empty cart with a ₹0 total. Removing the header produced a Bearer setup tool error. Both processes were stopped. Production and Claude Code/Cursor/Inspector execution remain pending.

## Genie agent verification

Six [agent tests](../backend/agent/README.md#chat-and-suggestion-chips) passed with stubbed MCP tools. With the configured Neon database and REST demo login, the local fallback agent streamed `tool_call`, structured `tool_result`, `text` and `done` for search (eight of 14 biryani restaurants) and cart (empty, ₹0). A Pune biryani search returned zero matches, offered other Pune restaurants, and `Show menu` with history fetched the top alternative's menu. All three servers stopped. The LangGraph event mapping passed an isolated check with a fake chat model. A live Gemini provider call, streaming UI and deployment remain pending.

## Genie shell verification

Project-local npm install, lint and production build passed. The production login page returned HTTP 200. Headless Chrome against the API configured with the root `.env` verified invalid credentials, demo sign-in, live cart load, suggestion-to-draft, session reload and logout. With an isolated SQLite API, Chrome verified Priya sign-in, cart refresh, quantity changes, invalid and valid coupons, totals, the mobile sheet and item removal. Desktop and mobile screenshots were captured locally.

Message sending, SSE integration and checkout UI are pending. The demo uses local storage and Next.js rewrites for login and REST cart controls. The MCP commerce path and server-side session remain the production target. See [architecture](../ARCHITECTURE.md) and [frontend setup](../frontend/genie/README.md).

## Initial documentation verification

All 17 project Markdown files are non-empty; relative link targets checked with no missing files. All seven dataset file SHA256 hashes match the recorded scaffold-time originals. Inspection confirms the two backend entry points and generated Next.js template remain in place; this change wrote Markdown only. No runtime tests, dependency changes or Git operations were performed.
