# Project status — 24 December 2026 IST

Target Saturday 26 Dec evening submission; Sunday 27 Dec contingency before 23:59 IST deadline. Authenticated MCP, Genie and application deployment remain pending.

## Restaurant read API

The API loads 120 restaurants and 3,000 dishes locally, or 24 sample restaurants and 192 dishes if either dataset file is absent. The [read endpoints](contracts/rest-api.md#implemented-read-endpoints) and unknown-ID response passed a local Uvicorn HTTP smoke test. All five pytest tests passed with and without the dataset. The public assignment page did not expose a readable specification, so the read API follows Amit's supplied interface. Deployment verification is pending.

The [orders and tracking endpoints](contracts/rest-api.md#implemented-orders-and-tracking) follow Amit's supplied interface. All 29 API tests passed with isolated SQLite. A Neon smoke passed login, add, TWIGGY50, checkout, list and tracking. A fresh store load from Neon confirmed the order, an empty cart and a 409 for coupon reuse. Demo order `ORD3A6861014964` was retained. Application deployment and deployed restart verification are pending.

Hosted Neon PostgreSQL is the only runtime database. SQLite is for tests. The planned Genie stack is Gemini Flash via server-side `GEMINI_API_KEY` in a Next.js route handler that calls the same MCP server as external clients. A deterministic fallback agent uses the identical MCP tools. The implementation will use direct calls without LangChain or LangGraph. See [decisions](decisions.md).

| Item | State |
|---|---|
| Workspace | ~/VSCode/Twiggy; path change reported by Muse and current directory directly verified |
| Dataset | ZIP/extracted files present; 120 restaurants, 3000 dishes, 40 intents; original hashes verified during scaffold |
| Docs and skills | 17 initially empty files created, now filled with project knowledge |
| Frontend | Cached official create-next-app 16.5.3 template (TypeScript, App Router, Tailwind, ESLint, src, pnpm); generator reported post-creation error |
| API | Restaurant reads, menu, demo login, owned addresses, cart, coupons, orders and tracking covered by the API suite |
| MCP | Minimal Python SDK Streamable HTTP entry point, zero registered tools/auth |
| Database | Neon checkout and store reload verified using gitignored `.env` |
| Dependencies/runtime | API runtime verified in the existing venv; other services pending |
| Git | Local repository and scaffold commits present |
| Deployment | Pending, no live URLs or evaluator credentials |
| Features/evals | Genie flow, authenticated MCP and intent evals pending |

## Blockers and next steps

1. Verify official REST/MCP contracts and auth, pricing, category/description, ETA and tracking unknowns from brief. Confirm dataset redistribution rights.
2. Confirm model budget, deployment accounts and evaluator accounts/addresses.
3. Confirm submission repository visibility and dataset redistribution rights with Amit.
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

## Latest documentation verification

All 17 project Markdown files are non-empty; relative link targets checked with no missing files. All seven dataset file SHA256 hashes match the recorded scaffold-time originals. Inspection confirms the two backend entry points and generated Next.js template remain in place; this change wrote Markdown only. No runtime tests, dependency changes or Git operations were performed.
