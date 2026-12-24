# Decisions

| Decision | Rationale / state |
|---|---|
| Monorepo, separate frontend/backend | Clear boundaries, independent deploys, easy agent onboarding |
| Next.js App Router, TypeScript, Tailwind, pnpm | Amit directed Next.js and proper generator; shadcn only as needed |
| FastAPI/PostgreSQL, SQLAlchemy 2, Alembic, uv, Pytest, Ruff | Proposed stack, scaffold authorized; formal stack lock pending |
| Separate Python MCP SDK service | Remote external client access and exact tool surface; MCP calls REST with bearer, never DB |
| Direct bounded LLM loop + official TypeScript MCP client | Simpler walkthrough than LangGraph or multi-agent orchestration |
| Sync SQLAlchemy, integer paise | Readable transactions, exact money |
| Elapsed-time tracking | No Redis/worker initially |
| SSE seven events with correlation IDs | Visible tools and authoritative cart/order updates, see architecture |
| Simple expiring JWT, no refresh lifecycle | Smaller auth scope; OAuth depends on verified requirements |
| Local Compose only PostgreSQL; native apps | Simplifies local work; deployment Dockerfiles as needed |
| Vercel + Railway + Railway PostgreSQL | Proposed fewer accounts/config; unverified |
| Focused docs + three skills | Amit required agent knowledge and handover; no duplicated definitions |
| Framework-first, purposeful files | Avoid speculative abstractions and placeholder modules |
| Simple optional env flags | No flag platform, mandatory features always enabled |
| Original extracted dataset tracked, ZIP ignored | Reproducible seed, no duplicate archive; public redistribution permission pending |
| Saturday evening submission | Sunday buffer, mandatory reliability over stretch |

Avoid initially Turborepo/Nx, vector DB/RAG, generic repository/shared SDK, event bus, Redis/queues, multiple model providers, long-term memory and additional services. Document changes here with date and rationale, link changed contract/rule or deployment knowledge.
