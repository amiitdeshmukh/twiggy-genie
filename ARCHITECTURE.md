# Architecture

This describes the target architecture; implementation status is tracked in [STATUS](docs/STATUS.md).

```mermaid
flowchart LR
    Browser --> Genie[Next.js server]
    Genie <--> LLM[Model provider]
    Genie --> MCP[Remote Streamable HTTP MCP]
    External[External MCP client] --> MCP
    MCP --> API[FastAPI REST]
    API --> DB[(PostgreSQL)]
```

## Boundaries and flows

| Service | Responsibility |
|---|---|
| Genie | Login/session UI, streaming chat, bounded LLM loop, MCP client, structured cards and live state |
| MCP | Exact ten-tool surface, authenticated request context, schema validation, REST forwarding and safe tool errors |
| REST | Authorization, search/menu, pricing, cart, address, coupons, atomic orders, tracking |
| PostgreSQL | Durable data, constraints and transaction integrity |

Login through Next server to the API's eventual verified auth endpoint. Genie retains the expiring bearer server-side through an HttpOnly session cookie. MCP receives it over HTTPS, verifies/handles identity according to the final auth design and forwards it per request. REST validates identity and ownership. External clients connect to the same MCP endpoint. Login path and OAuth compatibility are pending; [security](docs/security.md) owns details.

Chat sends conversation context and MCP schemas to the LLM; each tool call is executed through MCP; results feed the model and typed UI. Bounded loop, timeouts and malformed argument handling. SSE events (with correlation IDs): assistant_delta, tool_started, tool_result, cart_updated, order_updated, error, done. Cards render structured tool results; state update events carry authoritative MCP results. Card buttons also traverse Next route handlers and MCP. Basic multi-turn continuity is required; durable conversation memory is optional.

## Planned data model

| Entity | Relationships/invariants |
|---|---|
| users | Own addresses, cart, orders, redemptions |
| addresses | User-owned coordinates and address data |
| restaurants, dishes | Original IDs; dish belongs to restaurant |
| carts, cart_items | Unique active cart per user; restaurant and dish references |
| coupons, coupon_redemptions | Unique user/coupon pair |
| orders, order_items | Purchase snapshots, address and final totals, placed_at, retry identifier if supported |

Integer paise; UTC timestamps; synchronous SQLAlchemy and Alembic proposed. Atomic checkout and elapsed-time tracking follow [domain rules](docs/domain-rules.md). No tables/migrations implemented yet.

## Deployment and trade-offs

Target Vercel Genie, Railway API and MCP, Railway PostgreSQL. Native local processes with Compose database. See [deployment](docs/deployment.md). Three services demonstrate independent MCP integration and enforce a single commerce source; synchronous sessions and direct model loop reduce walkthrough complexity.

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

- Genie: src/app/login, orders/[orderId], api/auth, api/chat, api/actions; components grouped by layout, chat, restaurants, cart, orders and generated UI; features/auth and features/chat for hooks/reducer; server/auth, server/agent and server/mcp for server-only logic; types for shared commerce, chat, MCP and stream-event definitions. Start cart/order state within application state, split modules when warranted.
- API: app/api/routes and deps, core/config/security/errors, db/base/session/seed, domain models and request/response schemas, services for auth, restaurant, cart, coupon, pricing, order and ETA as needed. Alembic migrations and unit/integration/contract tests.
- MCP: app/main, server, config, auth, commerce_client, errors, schemas; tool groups restaurants, cart and orders; registry/auth/tool tests and an external smoke script.
- Evaluation runner: evals/run_intents.py when implemented, with redacted results only after real runs.

Independent manifests and lockfiles per service; no shared package or extra monorepo orchestrator.
