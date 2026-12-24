# Decisions

| Decision | Rationale / state |
|---|---|
| Monorepo, separate frontend/backend | Clear boundaries, independent deploys, easy agent onboarding |
| Next.js App Router, TypeScript, Tailwind, pnpm | Amit directed Next.js and proper generator; shadcn only as needed |
| FastAPI, psycopg and Neon PostgreSQL | Hosted Neon is the only runtime database (24 Dec). SQLite is reserved for isolated tests. |
| Separate Python MCP SDK service | Remote external client access and exact tool surface; MCP calls REST with bearer, never DB |
| Gemini Flash via server-side `GEMINI_API_KEY` | Locked 24 Dec. A Next.js route handler calls the same MCP server as external clients. A deterministic fallback agent uses the identical MCP tools. Implement directly without LangChain or LangGraph. |
| Single JSON state row, integer paise | One write commits the order, redemption and cart clear together. One API worker owns in-memory state. |
| Elapsed-time tracking | No Redis/worker initially |
| SSE seven events with correlation IDs | Visible tools and authoritative cart/order updates, see architecture |
| Simple expiring JWT, no refresh lifecycle | Smaller auth scope; OAuth depends on verified requirements |
| Vercel and Railway for application hosting | Deployment targets remain unverified. |
| Focused docs + three skills | Amit required agent knowledge and handover; no duplicated definitions |
| Framework-first, purposeful files | Avoid speculative abstractions and placeholder modules |
| Simple optional env flags | No flag platform, mandatory features always enabled |
| Original dataset ignored by Git | Preserve IDs and source files in the local workspace. |
| Saturday evening submission | Sunday buffer, mandatory reliability over stretch |

Avoid initially Turborepo/Nx, vector DB/RAG, generic repository/shared SDK, event bus, Redis/queues, multiple model providers, long-term memory and additional services. Document changes here with date and rationale, link changed contract/rule or deployment knowledge.
