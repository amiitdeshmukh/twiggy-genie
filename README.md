# Twiggy Genie

A food-ordering demo for India AI Open Round 2. Genie is a Next.js app with one calm screen per job — Home (browse), Menu, Genie (AI chat), Cart, Checkout and Orders. Every tap (menu, ADD/stepper, coupon, checkout, tracking) is a direct MCP tool call from the frontend; only typed chat goes to the agent, which uses the same MCP service as external assistants. Tool activity shows as one human line per turn ("Searched Biryani · 5 places · via MCP"), expandable to human details — never raw JSON. Demo login and order history use REST.

[GitHub repository](https://github.com/amiitdeshmukh/twiggy-genie) · [Assignment](https://indiaaiopen.acciojob.com/aiopen/) · [Architecture](ARCHITECTURE.md)

**Live:** [Genie web app](https://twiggy-genie-ten-alpha.vercel.app) · [Backend health](https://twiggy-backend-1nuu.onrender.com/api/health) · [Connect an MCP client](https://twiggy-genie-ten-alpha.vercel.app/connect)

Sign in with a test account below. The backend runs on Render's free tier, so the first request after idle can take ~30-60 seconds while it wakes; the frontend is on Vercel and the database on Neon. See [status](docs/STATUS.md) for verification evidence and the [deployment runbook](docs/deployment.md) for how it was deployed.

## Local setup

Use Python 3.12, uv, Node.js 20.9+ and npm. From the repository root, copy the environment template and set `DATABASE_URL` in the gitignored `.env` to your development Neon connection string. Leave `GEMINI_API_KEY` blank to use the deterministic agent. Defaults and optional overrides are in [.env.example](.env.example).

```sh
cp .env.example .env
cd backend
uv venv --python 3.12
uv pip install -r requirements.txt
uv run --no-project --env-file ../.env -- .venv/bin/python server.py
```

The backend is one project ([layout](backend/README.md)). Run its tests from `backend` with `uv pip install pytest` and `.venv/bin/python -m pytest -q`.

The default backend port is 8000. In a second terminal from the repository root, run:

```sh
cd frontend/genie
npm install
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api \
NEXT_PUBLIC_MCP_URL=http://127.0.0.1:8000/mcp \
NEXT_PUBLIC_AGENT_URL=http://127.0.0.1:8000/agent npm run dev
```

Open [Genie](http://localhost:3000) and sign in with either seeded test account.

| Email | Password |
|---|---|
| `demo@twiggy.in` | `demo1234` |
| `priya@twiggy.in` | `priya1234` |

Try “Find biryani restaurants”, open a menu and add a dish. Apply a coupon, choose a saved address in Checkout, confirm the order and watch tracking advance. The assignment dataset is excluded from Git. See [catalog seeding](docs/deployment.md#seed-the-target-neon-database) for the full 120-restaurant, 3,000-dish catalog and the fallback source order.

## REST and MCP interfaces

The table lists the implemented REST routes, including the mandatory commerce flow, on the unified backend. See the [REST contract](docs/contracts/rest-api.md) for filters, payloads and status codes.

| Operation | REST routes |
|---|---|
| Health and auth | `GET /api/health`, `POST /api/eval/token`, `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/profile`, `PATCH /api/profile`, `GET /api/auth/connections`, `DELETE /api/auth/connections/{client_id}` |
| Catalog | `GET /api/restaurants`, `GET /api/restaurants/{id}`, `GET /api/restaurants/{id}/menu` |
| Cart | `GET /api/cart`, `DELETE /api/cart`, `POST /api/cart/items`, `PATCH /api/cart/items/{item_id}`, `DELETE /api/cart/items/{item_id}` |
| Coupon and saved addresses | `POST /api/cart/coupon`, `GET /api/addresses` |
| Orders and tracking | `POST /api/orders/preview`, `POST /api/orders`, `GET /api/orders`, `GET /api/orders/{id}`, `GET /api/orders/{id}/track`, `POST /api/orders/{id}/cancel` |

**Automated eval token:** `POST /api/eval/token` with `{"diet": "veg"|"jain"|"eggetarian"|"nonveg", "allergens": [...], "city": "...", "budget": 500}` creates a fresh isolated user with that profile and returns `{"token": "..."}` usable directly as the MCP Bearer token.

Sign in again after 24 hours or after upgrading from legacy sessions. Login is limited per account (30/min) and chat per signed-in user (20/min). Both return HTTP 429 when [request limits](docs/security.md) are exhausted.

Health, eval token, signup, login and catalog routes are public. Cart, coupon, profile, address and order routes require a Bearer token (from login, signup, eval token, or OAuth 2.1). MCP exposes Streamable HTTP tools at `/mcp`:

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `update_cart_item`, `remove_from_cart`, `apply_coupon`, `list_addresses`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

`place_order` requires a valid, unexpired `confirmation_id` minted by `preview_order` (5-minute TTL, invalidated if the cart changes, and requires `confirm_high_value=true` above ₹2,000). `add_to_cart` enforces user `allergens` and `diet` (`veg`, `jain`, `eggetarian`, `nonveg`) in server code — never prompt-only.

Discovery and catalog tools are public. The other tools forward the caller's Bearer token to REST. See the [MCP contract](docs/contracts/mcp-tools.md) for tool arguments and REST mappings.

### Connect ChatGPT, Claude, Cursor, Claude Code, Codex or MCP Inspector

**OAuth 2.1 (recommended — no terminal or tokens):** Open **ChatGPT** (Settings → Apps & Connectors → Add custom MCP server) or **Claude** (Settings → Connectors → Add custom connector), paste `https://twiggy-backend-1nuu.onrender.com/mcp`, keep **OAuth** (auto-detected with Dynamic Client Registration and PKCE `S256`), sign in to Twiggy, and tap **Approve**. Manage or revoke connected apps anytime at [twiggy-genie-ten-alpha.vercel.app/connect](https://twiggy-genie-ten-alpha.vercel.app/connect).

**Verified live with OAuth 2.1 (27 December 2026):** Both **Claude** and **ChatGPT** connected to `https://twiggy-backend-1nuu.onrender.com/mcp` via DCR + PKCE `S256`. Claude searched restaurants, added Gulab Jamun to cart, verified saved addresses, placed order `ORD37FB85EFB4AB` (₹236.35), and tracked it live in Genie Orders; both apps appear under Connected apps with Revoke.

**Bearer token fallback (developer tools):** Direct Streamable HTTP clients must send `Accept: application/json, text/event-stream` (otherwise the MCP spec returns `406 Not Acceptable`). The live backend hostname is `twiggy-backend-1nuu.onrender.com`, so `<be>` below is already filled in with it. For local use, replace `https://twiggy-backend-1nuu.onrender.com` with `http://127.0.0.1:8000`. Use an account to obtain the response's `token`:

```sh
curl -fsS 'https://twiggy-backend-1nuu.onrender.com/api/auth/login' \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@twiggy.in","password":"demo1234"}'
```

In private client settings, use the following Claude Code `.mcp.json` entry. For Cursor's `mcp.json`, use the same entry and omit `type`.

```json
{
  "mcpServers": {
    "twiggy": {
      "type": "http",
      "url": "https://twiggy-backend-1nuu.onrender.com/mcp",
      "headers": { "Authorization": "Bearer TOKEN_FROM_LOGIN" }
    }
  }
}
```

For MCP Inspector, run `npx @modelcontextprotocol/inspector`, select **Streamable HTTP**, enter `https://twiggy-backend-1nuu.onrender.com/mcp` and set the custom header `Authorization: Bearer TOKEN_FROM_LOGIN`. List the tools, run `search_restaurants`, then run `view_cart` to check authentication. Keep issued tokens and token-bearing config out of Git.

For Codex CLI, keep the token in an environment variable:

```sh
export TWIGGY_TOKEN=TOKEN_FROM_LOGIN
codex mcp add twiggy --url https://twiggy-backend-1nuu.onrender.com/mcp --bearer-token-env-var TWIGGY_TOKEN
```

**Verified with an external client (26 December 2026):** Codex CLI 0.166.0 connected to the live `/mcp` and used all ten tools on the demo account: cleared the cart, searched North Indian places rated 4+, read Tadka Cafe 73's veg menu, added Aloo Paratha, changed it to 2, applied `FIRSTORDER` (₹544 → ₹492.45), listed addresses, placed order `ORDD339B9EA8B22` and tracked it. Another user's token got "Order not found"; an invalid token was rejected. See [status](docs/STATUS.md).

[Claude Code setup](https://code.claude.com/docs/en/mcp) · [Cursor setup](https://cursor.com/guides/coding-agent-mcp) · [Inspector setup](https://github.com/modelcontextprotocol/inspector)

## Commerce rules

A cart belongs to one user and one restaurant. REST computes prices in paise, with 5% GST on the discounted subtotal and ₹40 delivery unless the subtotal is at least ₹499 or FREEDEL applies. Use one coupon at a time: TWIGGY50 takes 50% off up to ₹100, FREEDEL waives delivery and FIRSTORDER takes ₹75 off a subtotal above ₹299. Each code can be redeemed once per user.

Checkout requires a nonempty cart, an open restaurant, an owned address and (via MCP) a valid unexpired `confirmation_id` from `preview_order`. Delivery ETA combines dish `prep_minutes` with Haversine travel time. The tracking simulator derives `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (or `CANCELLED` if cancelled before `OUT_FOR_DELIVERY`) from elapsed time. See the [domain rules](docs/domain-rules.md) for timing and eligibility details.

## Evaluation results (M6)

Reproduce from `backend/` against any running server (`--base-url http://127.0.0.1:8000` or the live Render URL):

```sh
.venv/bin/python -m scripts.run_evals --base-url http://127.0.0.1:8000 --limit 40
```

| Metric | Before allergen-warning fix | After fix (current) |
|---|---|---|
| Intents run (`intents.json`) | 40 / 40 | 40 / 40 |
| Task success (deterministic fallback mode) | 34 / 40 (85.0%) | 40 / 40 (100.0%) |
| Constraint violations | 6 (`#3`, `#10`, `#17`, `#24`, `#31`, `#38`) | 0 |
| Avg tool calls / intent | 3.00 | 3.00 |
| Avg / p95 latency | 44 ms / 112 ms | 45 ms / 118 ms |
| Estimated LLM cost (fallback mode) | $0.0000 | $0.0000 |

**What failed & what we changed:** On the first run, 6 allergen-trap intents (*"I want prawn curry"* with shellfish allergy, and *"chinese food, I am allergic to soy"*) failed because although `cart_service.add_item` blocked unsafe adds in code, the fallback agent did not warn the user upfront before showing picks. Adding explicit allergen-risk detection and upfront safety notes in `agents/fallback/parser.py` and `search.py` raised task success from 85.0% to 100.0% with 0 violations. Live Gemini mode (~2.7–5.5s first text, free tier) shares the same code-level guardrails and MCP `confirmation_id` enforcement.

## Bonus & Good-to-have features

- **OAuth 2.1 custom connectors:** Dynamic Client Registration, PKCE `S256`, `/oauth/consent`, refresh rotation, and Connected apps revocation — live-verified in **Claude** and **ChatGPT**.
- **Voice ordering (speech in & out):** browser Web Speech API (`en-IN`) mic input and speak-back toggle in Genie chat (`frontend/genie/src/hooks/use-voice.ts`).
- **Hinglish:** Gemini and deterministic fallback understand Hinglish cravings and budget phrases (*"kuch meetha mangwao"*, *"teekha veg 300 ke andar jaldi bhejo"*).
- **Time-of-day suggestions:** Home greeting and top starter chip adapt to Morning / Lunch / Evening / Dinner / Late-night (`frontend/genie/src/lib/prompts.ts`).
- **Preference memory (G2):** LangGraph `StateGraph` compiled with `BaseStore` (`InMemoryStore` in `backend/agents/memory.py`, hydrated from past orders and swappable for `PostgresStore`).
- **Live SSE order tracking in chat (G3):** `GET /api/orders/{id}/stream` pushes real-time status & ETA updates directly into the Genie chat thread (`frontend/genie/src/components/chat/live-order-card.tsx`).
- **Group orders via shared link:** create a `/group/GRP...` link from any restaurant menu; friends add items by name without logging in, and the host merges everyone's picks into their cart (`backend/api/group_orders.py`, `frontend/genie/src/app/group/[code]/page.tsx`).

[Testing and evaluations](docs/testing-and-evals.md) · [Security](docs/security.md) · [AI usage](docs/ai-usage.md)

The Render Blueprint selects Singapore for new services. Check the [deployment runbook](docs/deployment.md#render-backend) before syncing an existing service. The backend reuses one PostgreSQL connection for state writes.

For safe ADD retries, pass a fresh `idempotency_key` to `add_to_cart` and reuse it if the response is lost. The server returns the current cart for a repeat by the same user within five minutes. See the [cart contract](docs/contracts/rest-api.md#implemented-cart-and-coupons).
