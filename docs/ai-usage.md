# AI usage log

Amit Deshmukh owns scope, product and engineering decisions, and commit and deployment authorization. Muse orchestrated planning and reviewed the work, supplied assignment context and reported dataset preparation. Codex inspected the workspace, implemented the authorized slices and ran the recorded checks.

| Date | Assistance and decisions |
|---|---|
| 22 Dec 2026 | Muse summarized the assignment and coordinated planning. Amit chose a framework-first scaffold with focused contracts, project docs and three service skills. Codex scaffolded the repo, documented supplied requirements and checked dataset counts and hashes. |
| 24 Dec 2026 | Amit supplied the REST and MCP interfaces and chose demo Bearer auth, server-owned pricing and checkout, and Neon persistence. Codex built and verified catalog, auth, cart, coupons, ordering, tracking and the ten MCP adapters. |
| 24 Dec 2026 | Amit chose LangGraph with Gemini Flash and a deterministic fallback, plus a responsive Next.js and shadcn/ui Genie. Codex wired streaming and the MCP-backed agent, then built sign-in, tool and catalog cards, cart, checkout and tracking. |
| 24 Dec 2026 | Amit chose a single backend service and authorized the catalog seed. Codex built the unified entry point, Neon seed and hosting configuration. |
| 24 Dec 2026 | Amit authorized the final five-file docs pass and Git push. Codex checked the docs against implementation, verified public access to `main`, and re-ran the backend suites, unified backend smoke and Genie lint. |
| 24 Dec 2026 | Amit requested MCP-only cart controls. Codex migrated the cart panel, saved addresses and live tracking to the same-origin MCP proxy and checked the browser request trace. |
| 24 Dec 2026 | Amit requested a Bearer-only setup page. Codex built `/connect`, shared the session reader and checked both login states against the local production build. |
| 24 Dec 2026 | Amit supplied catalog facts and craving examples. Codex updated fallback search, the Gemini prompt and MCP search guidance, verified mocked chat replies and ran all three backend suites. |
| 24 Dec 2026 | Amit specified compact catalog cards, tool details and cart controls. Codex implemented the layout and checked the local production build in Chrome with mocked responses. |
| 24 Dec 2026 | Amit requested compact sign-in, checkout, tracking, MCP setup and a mobile cart bar. Codex updated the layouts and checked the production frontend in Chrome with mocked responses. |
| 26 Dec 2026 | Amit authorized Session security and request limits. Codex implemented and ran the local checks recorded in STATUS. |
| 26 Dec 2026 | Amit authorized Singapore configuration and connection reuse. Codex implemented and ran the local checks recorded in STATUS. |
| 26 Dec 2026 | Amit asked for a senior-level UI redesign. Copilot reviewed the screens, proposed six pieces, implemented them after approval and ran the local checks recorded in STATUS. |
| 26 Dec 2026 | Amit authorized backend ADD deduplication, timeout alignment and tracking connection reuse. Codex ran isolated suites and a loopback lost-response check. Storage migration deferred pending PostgreSQL rollback proof. |
| 26 Dec 2026 | Amit requested Account and user rate limits. Codex implemented the backend change and verified the cases recorded in STATUS. |
| 26 Dec 2026 | Amit requested Agent-owned ADD keys and five-minute retries. Codex implemented the backend change and verified the cases recorded in STATUS. |
| 26 Dec 2026 | Amit moved all remaining work to Copilot, with Codex reviewing. Copilot labelled the ten MCP tools and ran them from Codex CLI against the live server. |
| 27 Dec 2026 | Copilot refactored backend (`core/`, `db/`, `schemas/`, `services/`, `api/`, `agents/`) and frontend (`hooks/`, `components/{layout,screens,chat,food}/`), removed dead code, implemented OAuth 2.1 plugin connect (Slice D) + interactive `/connect` wizard, and verified 70 backend tests + frontend build. |
| 27 Dec 2026 | Copilot added `POST /api/auth/signup` (salted `scrypt` + saved address), replaced UI demo buttons with Sign in / Create account tabs, raised login rate limit to 30/min, and recorded live Claude/ChatGPT OAuth 2.1 and load-test results. |

[Status](STATUS.md) records local evidence and remaining hosted checks. Live Gemini, deployment and intent evaluation results remain pending.
| 28 Dec 2026 | Amit reported Genie chat checkout looping instead of placing his order and authorized a safe fix + deploy. Muse inspected his stored chat turns in Neon (read-only), found preview_order minted confirmation IDs that were never carried to place_order and a timeout reply that contradicted successful adds, implemented deterministic confirmation handling in `backend/agents/turn.py` (explicit "order it"/"yes" after a preview question places the current cart via MCP preview_order -> place_order, high-value second confirmation preserved), raised the agent recursion limit, and verified 86 backend tests passing before pushing for Render auto-deploy. |
