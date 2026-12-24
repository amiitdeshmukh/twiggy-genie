# Project status · 24 December 2026 IST

Twiggy Genie is implemented and the ordering journey has passed locally. **Render and Vercel deployment are pending.** The [public GitHub repository](https://github.com/amiitdeshmukh/twiggy-genie) was verified via an unauthenticated read of `main`. The assignment dataset is ignored and absent from tracked files.

## Verified locally

| Area | Evidence |
|---|---|
| Backend suites | Re-run for this docs pass: 29 REST, four MCP and seven agent tests passed. The REST suite isolates state in SQLite. |
| Neon | The configured database was seeded twice with 120 restaurants and 3,000 dishes. A DB-only catalog read matched original IDs and dish-to-restaurant links. A fresh store load after checkout found the order, empty cart and persisted coupon redemption. |
| Unified backend | Re-run on localhost with disposable SQLite: manifest, both health checks, 120 restaurants from local dataset files, demo login, ten MCP tools, authenticated cart read and fallback SSE. A prior smoke accepted a simulated Render hostname and rejected an untrusted Origin with 403. |
| Frontend | Prior Chrome runs covered demo and Priya sign-in, streaming search and menu cards, cart updates and coupons, retry, discounted checkout to a selected address, and tracking advancing to Confirmed. Desktop and mobile flows were exercised. Lint passed again with one existing PostCSS warning. The prior production build passed with webpack after a local Turbopack worker-port error. |

### Genie agent verification

Fallback search, menu and cart ran through the local MCP server. The LangGraph event mapping was exercised with a fake model. Live Gemini inference is pending.

### Genie chat verification

The desktop and mobile Chrome smoke covered opening tool arguments and results, menu navigation, adding a dish and refreshing the cart. A simulated HTTP 503 was recovered using Retry.

## Remaining before submission

1. Confirm the target Neon database is seeded, then deploy the Render Blueprint and verify backend health and catalog counts. Follow the [exact dashboard steps](deployment.md#render-backend).
2. Configure a server-side Gemini key and verify a real model turn. Verify keyless fallback separately.
3. Deploy Genie on Vercel with the live API and agent URLs. Run the hosted sign-in-to-tracking journey, check mobile and persistence across a backend restart, and verify Bearer MCP from an external client. Follow the [frontend and MCP steps](deployment.md#vercel-frontend-and-external-mcp).
4. Run the [intent evaluations](testing-and-evals.md#intent-evaluation) and record actual results. Container build and hosted smoke evidence are pending.
5. Submit the repository and verified live links on **Saturday, 26 December, evening IST**. Sunday, 27 December is contingency before 23:59 IST.
6. Prepare the 20-minute walkthrough. Rehearse the flow, explain the auth and checkout boundaries, and practice debugging and making a small change.

See [AI usage](ai-usage.md) for attribution and [AGENTS.md](../AGENTS.md) for the maintenance workflow.
