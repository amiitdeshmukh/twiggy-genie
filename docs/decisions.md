# Decisions

| Decision | Rationale / state |
|---|---|
| Monorepo, separate frontend/backend | Keep app boundaries clear within the monorepo. |
| Next.js App Router, TypeScript, Tailwind, pnpm and shadcn/ui | Use the official generator and established UI packages. |
| FastAPI, psycopg and Neon PostgreSQL | Neon Singapore is the approved runtime database region. SQLite is reserved for isolated tests. |
| Python MCP SDK Streamable HTTP | Ten tools serve external clients and forward Bearer authorization to REST. |
| LangGraph/LangChain with Gemini Flash and deterministic fallback | Genie agent uses server-side `GEMINI_API_KEY`. Both paths use the same MCP tools as external clients. |
| Single JSON state row, integer paise | One write commits the order, redemption and cart clear together. One API worker owns in-memory state. |
| Concierge and persistent cart | Warm off-white and burnt-orange, DM Sans, premium minimal, mobile-first. Use no fake food photos. |
| One coupon per order and 5% GST | Pricing and coupon eligibility follow the [domain rules](domain-rules.md#cart-and-pricing). |
| Delivery ₹40, free above ₹499 or with FREEDEL | Approved target. The current REST API waives the fee at ₹499 inclusive. |
| Order simulator with roughly 45-second steps | Approved target. Current elapsed-time [tracking offsets](domain-rules.md#addresses-ordering-and-tracking) remain in effect. |
| Agent SSE with five event types | Text, tool calls, structured results, errors and completion follow the [agent contract](../backend/agents/README.md#chat-and-suggestion-chips). |
| Test accounts and Bearer MCP auth | REST validates the demo login token and owns user scope. OAuth depends on verified requirements. |
| Vercel frontend and one Docker service for API, MCP and agent | Render Blueprint and Railway config use the same image. Deployment remains pending. |
| Focused docs + three skills | Amit required agent knowledge and handover; no duplicated definitions |
| Framework-first, purposeful files | Avoid speculative abstractions and placeholder modules |
| Simple optional env flags | No flag platform, mandatory features always enabled |
| Public repo with dataset excluded from Git | Preserve IDs and source files in the local workspace. |
| Saturday 26 December evening IST submission | Sunday contingency. |

Avoid initially Turborepo/Nx, vector DB/RAG, generic repository/shared SDK, event bus, Redis/queues, multiple model providers and long-term memory. Document changes here with date and rationale, link changed contract/rule or deployment knowledge.
