# Architecture

This describes the target architecture; implementation status is tracked in [STATUS](docs/STATUS.md).

```mermaid
flowchart LR
    Browser --> Genie[Next.js server]
    Genie --> Agent[FastAPI Genie agent]
    Agent <--> LLM[Gemini Flash]
    Agent --> MCP[Remote Streamable HTTP MCP]
    External[External MCP client] --> MCP
    MCP --> API[FastAPI REST]
    API --> DB[(Neon PostgreSQL)]
```

## Boundaries and flows

| Service | Responsibility |
|---|---|
| Genie | Demo sign-in, streaming chat, structured catalog and tool activity, live cart, checkout and tracking. |
| Agent | Chat SSE, bounded Gemini loop or deterministic fallback, request-scoped MCP client and checkout confirmation |
| MCP | Exact ten-tool surface, authenticated request context, schema validation, REST forwarding and safe tool errors |
| REST | Authorization, search/menu, pricing, cart, address, coupons, atomic orders, tracking |
| Neon PostgreSQL | Durable commerce state and atomic checkout writes |

The demo shell uses a narrow Next.js rewrite for REST sign-in and the requested direct cart controls. The browser stores the demo bearer and user in local storage. Move cart controls to MCP and update the session before production. The target Genie session retains an expiring bearer server-side through an HttpOnly session cookie. MCP receives it over HTTPS, verifies/handles identity according to the final auth design and forwards it per request. REST validates identity and ownership. External clients connect to the same MCP endpoint. OAuth compatibility is pending; [security](docs/security.md) owns details.

The [agent chat contract](backend/agent/README.md#chat-and-suggestion-chips) accepts conversation history and streams text, tool calls, structured results, errors and completion. The agent sends MCP schemas to Gemini when configured. Fallback uses history to recover search and menu context. Genie consumes the stream through `/agent/chat`, renders catalog cards from structured tool results, and sends card actions as chat messages through the agent to MCP. Successful cart tool events trigger a fresh cart read.

Checkout sends the selected address confirmation through the same chat stream. A successful `place_order` tool result opens tracking and refreshes the cart. Checkout address reads and the tracking view use authenticated, GET-only REST routes. The latest order comes from the order list, and the open tracking view refreshes status every five seconds through delivery.

## Planned data model

| Entity | Relationships/invariants |
|---|---|
| users | Own addresses, cart, orders, redemptions |
| addresses | User-owned coordinates and address data |
| restaurants, dishes | Original IDs; dish belongs to restaurant |
| carts, cart_items | Unique active cart per user; restaurant and dish references |
| coupons, coupon_redemptions | Unique user/coupon pair |
| orders, order_items | Purchase snapshots, address and final totals, placed_at, retry identifier if supported |

The current API uses integer paise, UTC epoch seconds and one persisted JSON state row. Atomic checkout and elapsed-time tracking follow [domain rules](docs/domain-rules.md). SQLAlchemy and Alembic remain proposals for the relational model above.

## Deployment and trade-offs

Target Vercel Genie and one Docker service for REST, MCP and the agent, backed by Neon PostgreSQL in Singapore. The components communicate over loopback on the same port. See [deployment](docs/deployment.md) for worker and catalog settings.

| Failure | Target recovery |
|---|---|
| LLM timeout or malformed tool call | Bounded retries for safe requests, clear error |
| MCP/REST unavailable | Surface failure and preserve authoritative state |
| Duplicate order or concurrent mutation | Transaction/constraint and idempotency handling |
| Connection interrupted | Reconcile user cart/order state via MCP |
| DB failure | Atomic rollback; avoid false success |
| Expired session | Reauthenticate |
| Untrusted dataset text | Robust backend enforcement and agent policy |

Scale only after mandatory delivery: stateless MCP if supported, more service instances, appropriate indexes/connection limits and observability; background workers only if derived tracking proves insufficient. Secrets remain server-side; dataset content is untrusted. See [security](docs/security.md) and [decisions](docs/decisions.md).

## Planned implementation layout

Create these modules as real features require them; the current boilerplates contain only entry points and generated files.

- Genie: src/app/login, orders/[orderId], api/auth, api/chat, api/actions; components grouped by layout, chat, restaurants, cart, orders and generated UI; features/auth and features/chat for hooks/reducer; server/auth for server-side session handling; types for shared commerce, chat, MCP and stream-event definitions. Start cart/order state within application state, split modules when warranted.
- Agent: `backend/agent/main.py` handles SSE, MCP and Gemini; `fallback.py` handles command parsing and checkout.
- API: app/api/routes and deps, core/config/security/errors, db/base/session/seed, domain models and request/response schemas, services for auth, restaurant, cart, coupon, pricing, order and ETA as needed. Alembic migrations and unit/integration/contract tests.
- MCP: app/main, server, config, auth, commerce_client, errors, schemas; tool groups restaurants, cart and orders; registry/auth/tool tests and an external smoke script.
- Evaluation runner: evals/run_intents.py when implemented, with redacted results only after real runs.

Standalone development manifests and one shared backend requirements file for Docker.
