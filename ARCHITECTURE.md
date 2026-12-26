# Architecture

```mermaid
flowchart LR
    Genie["Genie · Next.js"] -->|chat SSE| Agent["Genie agent · FastAPI"]
    Agent <-->|model stream| Gemini["Gemini Flash"]
    Agent -->|Streamable HTTP| MCP["Twiggy MCP · FastMCP"]
    External["External assistant"] -->|Streamable HTTP| MCP
    MCP -->|REST with caller Bearer| REST["Commerce API · FastAPI"]
    Genie -->|cart, addresses and tracking via same-origin proxy| MCP
    Genie -.->|login and order snapshots| REST
    REST --> Neon[("Neon PostgreSQL")]
```

## Boundaries and flows

- **Genie** (`frontend/genie`) uses Next.js and shadcn/ui. Separate screens per job: Home (Genie box, then browse), Menu, Genie (chat), Cart, Checkout, Orders; bottom nav Home/Genie/Orders/Cart. The Home Genie box and the chat's suggestions append the delivery city to the message. Home lists restaurants in the first saved address's city, filtering and sorting on the client. Menu requests up to 50 dishes and groups version suffixes such as "(Large)" into one row; each version keeps its original dish ID. Closed restaurants are marked and cannot be added from. A rejected add from a second restaurant offers to remove the current lines and add the new dish. The frontend MCP client does one handshake per sign-in and then one request per tool call. UI taps are direct MCP tool calls from the frontend MCP client (`search_restaurants` feed, `get_menu`, `add_to_cart`/`update_cart_item`/`remove_from_cart`, `apply_coupon`, `list_addresses`, `place_order`, `track_order`) over Streamable HTTP through the same-origin `/mcp-server` proxy, with optimistic stepper/toast UI and serialized cart mutations. Only typed chat (or conversational chips) goes to the agent. Tool activity renders as one human line per turn, expandable to key-value details with the exact tool name as a small mono label. Login issues the demo token through REST. Recent orders and order snapshots use a GET-only REST proxy because MCP has no history or snapshot tool. Tracking polls every five seconds until delivery, pausing while the tab is hidden. The demo session is kept in browser local storage.
- **Agents** (`backend/agents`) streams text, tool calls, tool results, errors and completion from `POST /agent/chat`. `GEMINI_API_KEY` enables the bounded LangGraph/LangChain loop with Gemini Flash (default `gemini-3.5-flash-lite`). With the key unset, deterministic commands call the same MCP server. Checkout is a direct `place_order` MCP call from the Checkout screen (second confirmation over ₹2,000); the agent is only for conversation. See the [chat contract](backend/agents/README.md#chat-and-suggestion-chips).
- **MCP** (`backend/mcp_server`) uses the Python MCP SDK's Streamable HTTP transport and built-in OAuth 2.1 authorization server (discovery, Dynamic Client Registration, PKCE `S256`, `/oauth/consent`, refresh rotation, revocation, plus Bearer fallback). It exposes [twelve typed tools](docs/contracts/mcp-tools.md) (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `update_cart_item`, `remove_from_cart`, `apply_coupon`, `list_addresses`, `preview_order`, `place_order`, `track_order`, `cancel_order`), enforces server-side `confirmation_id` from `preview_order` on `place_order`, and forwards caller tokens to REST.
- **REST & Services** (`backend/api`, `backend/services`, `backend/db`, `backend/core`, `backend/schemas`; see the [folder layout](backend/README.md)) separates thin FastAPI routers from pure business services, central config, typed schemas and database persistence. `POST /api/orders` validates and records a purchase. External assistants follow the `place_order` tool's confirmation instruction before calling it.
- **Deployment** uses `backend/server.py` with one Uvicorn worker and one port for `/api`, `/mcp` and `/agent`. Agent-to-MCP and MCP-to-REST use loopback HTTP. The combined server shares a REST connection pool with 15-second keepalive. Every tracking poll sends the caller’s Bearer and recalculates the timeline from the owned order in memory. The root `Dockerfile` and `render.yaml` define the Render backend. Vercel hosts Genie separately. See the [runbook](docs/deployment.md) and [deployment status](docs/STATUS.md).

## Data model

| Storage | Contents |
|---|---|
| Neon `catalog_restaurants` and `catalog_dishes` | One row per original ID with a `payload JSONB` column. A dish's payload references its original restaurant ID. The API loads the catalog at startup. |
| Neon `kv`, key `state` | Serialized JSON in `v TEXT`. Carts and redeemed coupon codes are keyed by user ID, orders by order ID, and token digests map to user IDs and expiry times. Orders retain item, totals and address snapshots with Unix timestamps. |
| API fixtures | Two fixed test users with their owned addresses. |
| SQLite | Isolated commerce state for local tests. |

## Prompt injection and trade-offs

- **Untrusted text.** REST replaces restaurant descriptions matching known directive patterns with a cuisine-and-city summary. Gemini is instructed to treat tool data as untrusted. The model has no `place_order` tool. Deterministic confirmation gates Genie checkout, and REST enforces ownership and pricing. Chat and tool details render as text. See [security](docs/security.md) and [pending evals](docs/testing-and-evals.md#intent-evaluation).
- **State row.** A locked, single-row write keeps checkout, coupon redemption and cart clearing atomic in one worker. Normalized tables would support per-user updates, relational constraints and multi-worker scaling.
- **Tracking.** Elapsed-time stages need only the stored placement time and ETA, which avoids a background worker. The result simulates delivery progress.
- **Fallback.** Recognized commands keep core journeys usable without a model key. They cover a narrower language surface than Gemini. If Gemini fails after starting an ADD, Genie asks the user to check the cart and skips fallback replay.
- **OAuth 2.1 & Bearer auth.** REST, MCP and chat share hashed token validation. External assistants (Claude, ChatGPT, Cursor) connect via OAuth 2.1 (DCR + PKCE `S256` + `/oauth/consent` + refresh rotation + `/api/auth/connections` revocation), while Bearer login and `POST /api/eval/token` tokens remain supported as fallback. See [session expiry and request limits](docs/security.md).

The single worker reuses one autocommit Psycopg connection for the serialized state writes. The API probes the connection after 30 seconds idle and reconnects on a failed probe. It closes the connection on shutdown or transport failure. A failed write propagates without replay and memory updates only after success.

The [ADD retry key](docs/contracts/rest-api.md#implemented-cart-and-coupons) and cart share one locked write in the single worker. Expired keys are pruned on the next keyed ADD for that user. MCP gives REST 20 seconds per operation. The agent allows 25 seconds for MCP transport inside its 30-second model budget. Genie allows 60 seconds per browser tool call.

The Genie agent uses a LangChain MCP interceptor to overwrite model-supplied ADD keys with a new UUIDv4 per invocation. The browser and external clients supply their own keys. On startup the store adjusts legacy expiry times to the five-minute window measured from the original ADD.
