# Project status · 24 December 2026 IST

Twiggy Genie is implemented and the ordering journey has passed locally. **Render and Vercel deployment are pending.** The [public GitHub repository](https://github.com/amiitdeshmukh/twiggy-genie) was verified via an unauthenticated read of `main`. The assignment dataset is ignored and absent from tracked files.

## Verified locally

| Area | Evidence |
|---|---|
| Backend suites | Re-run for this docs pass: 29 REST, four MCP and seven agent tests passed. The REST suite isolates state in SQLite. |
| Neon | The configured database was seeded twice with 120 restaurants and 3,000 dishes. A DB-only catalog read matched original IDs and dish-to-restaurant links. A fresh store load after checkout found the order, empty cart and persisted coupon redemption. |
| Unified backend | Re-run on localhost with disposable SQLite: manifest, both health checks, 120 restaurants from local dataset files, demo login, ten MCP tools, authenticated cart read and fallback SSE. A prior smoke accepted a simulated Render hostname and rejected an untrusted Origin with 403. |
| Frontend | Production webpack build passed after Turbopack could not bind its worker port. Lint passed with one existing PostCSS warning. Headless Chrome passed the [MCP cart smoke](#genie-chat-verification). |
| Genie connector | Webpack production build and lint passed with the existing PostCSS warning. Chrome checked the header round trip, demo login (HTTP 200), token controls, client snippets and ten tools at widths from 320 to 1440 px. External clients still need hosted verification. |

### Genie agent verification

Fallback search, menu and cart ran through the local MCP server. The LangGraph event mapping was exercised with a fake model. Live Gemini inference is pending.

### Genie chat verification

Headless Chrome ran against Next.js, the fallback agent, FastMCP and REST with disposable SQLite. After demo sign-in and a chat add, quantity + took Mutton Biryani from ₹340.30 to ₹600.60. Returning to one item and applying FREEDEL removed ₹40 delivery and brought the total to ₹300.30. Browser traces showed `view_cart`, `update_cart_item`, `apply_coupon` and `remove_from_cart` at `/mcp-server`, zero direct cart REST calls and a 404 on the retired cart URL.

Retry refreshed the cart after a simulated connection failure. Mobile checkout and tracking through Confirmed exercised `list_addresses` and `track_order`. An invalid token signed the user out. The flow passed with default stateless JSON and again with stateful SSE, closing all 18 browser sessions.

## Remaining before submission

1. Confirm the target Neon database is seeded, then deploy the Render Blueprint and verify backend health and catalog counts. Follow the [exact dashboard steps](deployment.md#render-backend).
2. Configure a server-side Gemini key and verify a real model turn. Verify keyless fallback separately.
3. Deploy Genie on Vercel with the live API, MCP and agent URLs. Run the hosted sign-in-to-tracking journey, check mobile and persistence across a backend restart, and verify Bearer MCP from an external client. Follow the [frontend and MCP steps](deployment.md#vercel-frontend-and-external-mcp).
4. Run the [intent evaluations](testing-and-evals.md#intent-evaluation) and record actual results. Container build and hosted smoke evidence are pending.
5. Submit the repository and verified live links on **Saturday, 26 December, evening IST**. Sunday, 27 December is contingency before 23:59 IST.
6. Prepare the 20-minute walkthrough. Rehearse the flow, explain the auth and checkout boundaries, and practice debugging and making a small change.

See [AI usage](ai-usage.md) for attribution and [AGENTS.md](../AGENTS.md) for the maintenance workflow.
