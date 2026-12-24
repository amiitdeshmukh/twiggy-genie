# Project status — 24 December 2026 IST

Target Saturday 26 Dec evening submission; Sunday 27 Dec contingency before 23:59 IST deadline. Authenticated MCP and the Genie fallback journey from sign-in through checkout and tracking have been exercised locally. Application deployment is pending.

## Single-port backend verification

Render and Railway have configuration for the same backend image. Seeding Neon twice returned 120 restaurants and 3,000 dishes both times. A fresh catalog read without local JSON matched every original ID and dish-to-restaurant link. On localhost port 8010, the combined server returned its root manifest, both health responses and the 120-restaurant catalog. Demo login returned HTTP 200. The SDK discovered ten MCP tools, found 20 Bengaluru matches, and read the authenticated cart. Fallback chat returned `tool_call`, `tool_result`, `text` and `done`, with 14 biryani matches. A simulated Render hostname passed MCP validation and an untrusted Origin received 403. Uvicorn was stopped.

All 40 backend tests passed (29 REST, four MCP, seven agent). The combined smoke used the shared venv interpreter with existing dependencies because the offline cache lacked FastAPI. Container build and hosted verification are pending. See the [deployment runbook](deployment.md) for the dashboard steps and target database seed.

## Restaurant read API

The API prefers the Neon catalog, then loads the 120 restaurants and 3,000 dishes from local JSON, then uses 24 sample restaurants and 192 dishes when a dataset file is absent. The [read endpoints](contracts/rest-api.md#implemented-read-endpoints) and unknown-ID response passed a local Uvicorn HTTP smoke test. All five initial pytest tests passed with and without the dataset. The public assignment page did not expose a readable specification, so the read API follows Amit's supplied interface. Deployment verification is pending.

The [orders and tracking endpoints](contracts/rest-api.md#implemented-orders-and-tracking) follow Amit's supplied interface. All 29 API tests passed with isolated SQLite. A Neon smoke passed login, add, TWIGGY50, checkout, list and tracking. A fresh store load from Neon confirmed the order, an empty cart and a 409 for coupon reuse. Demo order `ORD3A6861014964` was retained. Application deployment and deployed restart verification are pending.

Hosted Neon PostgreSQL is the only runtime database. SQLite is for tests. See [decisions](decisions.md) for the approved future Genie stack.

| Item | State |
|---|---|
| Workspace | ~/VSCode/Twiggy; path change reported by Muse and current directory directly verified |
| Dataset | ZIP/extracted files present; 120 restaurants, 3000 dishes, 40 intents; original hashes verified during scaffold |
| Docs and skills | 17 initially empty files created, now filled with project knowledge |
| Frontend | Next.js sign-in, streaming chat, tool activity, restaurant and dish cards, live cart, checkout and tracking |
| API | Restaurant reads, menu, demo login, owned addresses, cart, coupons, orders and tracking covered by the API suite |
| MCP | Ten FastMCP tools at `/mcp`, with request-scoped Bearer forwarding to REST |
| Database | Neon checkout and store reload verified using gitignored `.env` |
| Agent | FastAPI chat SSE with LangGraph/Gemini and deterministic MCP fallback |
| Dependencies/runtime | API, MCP and agent runtimes verified in local virtual environments |
| Git | Local repository and scaffold commits present |
| Deployment | Render Blueprint and Railway config ready. Hosted build and smoke pending. |
| Features/evals | Genie search, menu, add-to-cart, checkout and tracking exercised locally. Intent evals pending. |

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

Six [agent tests](../backend/agent/README.md#chat-and-suggestion-chips) passed with stubbed MCP tools. With the configured Neon database and REST demo login, the local fallback agent streamed `tool_call`, structured `tool_result`, `text` and `done` for search (eight of 14 biryani restaurants) and cart (empty, ₹0). A Pune biryani search returned zero matches, offered other Pune restaurants, and `Show menu` with history fetched the top alternative's menu. All three servers stopped. The LangGraph event mapping passed an isolated check with a fake chat model. A live Gemini provider call and deployment remain pending.

## Genie shell verification

Project-local npm install, lint and production build passed. The production login page returned HTTP 200. Headless Chrome against the API configured with the root `.env` verified invalid credentials, demo sign-in, live cart load, suggestion-to-draft, session reload and logout. With an isolated SQLite API, Chrome verified Priya sign-in, cart refresh, quantity changes, invalid and valid coupons, totals, the mobile sheet and item removal. Desktop and mobile screenshots were captured locally.

The shell uses local storage and Next.js rewrites for login and the direct REST cart controls. Moving those controls to MCP and introducing a server-side session remain production targets. See [architecture](../ARCHITECTURE.md) and [frontend setup](../frontend/genie/README.md).

## Genie chat verification

Headless Chrome against the production frontend, local fallback agent, MCP and the API using the root Neon configuration verified demo login, biryani search, expanded tool arguments/results, View menu, Add Mutton Biryani (D1876) through chat and the refreshed cart. The browser verified conversation history, immediate suggestions, Shift+Enter, two-decimal GST, a simulated HTTP 503 with successful Retry and the mobile cart sheet. Screenshots are local under gitignored `test-results/genie/` (1440 × 1000 and 390 × 844). The demo cart was restored and all four services stopped.

`npm run lint` passed with the existing PostCSS warning. The production build passed with `npm run build -- --webpack` after the default Turbopack build hit a local worker port permission error.

## Genie checkout and tracking verification

Headless Chrome ran the production build against the fallback agent, MCP, and a disposable SQLite API. Demo signed in, found Tiffin Express 76, opened its menu, added Mutton Biryani, applied TWIGGY50 and selected Work. Checkout submitted the address confirmation through the agent and MCP, placed `ORDE6E5AE293247` for ₹235.30 and refreshed to an empty cart. Browser tracking showed all five steps and advanced from Placed to Confirmed on live polling. The tracking chip and a chat `track_order` result reopened the same order. The address load retried successfully after a simulated 502, and a direct browser POST to the order-read route returned 405.

The gitignored screenshots are `test-results/genie/checkout-desktop.png` (1440 × 1000) and `test-results/genie/tracking-mobile.png` (390 × 844). All four services stopped after the run. Seven agent, 29 API and four MCP tests passed. Lint had the existing PostCSS warning, and the production webpack build passed after Turbopack hit the local worker port permission error.

## Initial documentation verification

All 17 project Markdown files are non-empty; relative link targets checked with no missing files. All seven dataset file SHA256 hashes match the recorded scaffold-time originals. Inspection confirms the two backend entry points and generated Next.js template remain in place; this change wrote Markdown only. No runtime tests, dependency changes or Git operations were performed.
