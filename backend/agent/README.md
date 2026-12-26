# Twiggy Genie agent

Run from `backend/agent` after starting the [REST API and MCP server](../../README.md#local-setup).
For the combined backend, use `/agent/health` and `/agent/chat` on the shared port. See the [deployment runbook](../../docs/deployment.md).

```sh
uv venv
uv pip install -r requirements.txt
.venv/bin/python main.py
```

| Environment variable | Default |
|---|---|
| `PORT` | `8002` |
| `TWIGGY_MCP_URL` | `http://127.0.0.1:8001/mcp` |
| `GEMINI_API_KEY` | Unset. Set it to enable Gemini. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |

`GET /health` reports `{"status":"ok","mode":"fallback"}` or mode `gemini`.
Gemini uses LangGraph with MCP tools. Fallback parses commands and calls the same
tools. Both modes use the deterministic checkout confirmation flow. The agent forwards
each request's Bearer token to MCP, which delegates commerce to REST.

## Chat and suggestion chips

`POST /chat` accepts `{"message":"Show my cart","history":[]}`. Send the
`Authorization: Bearer <token>` header with a REST login token and include prior turns
as `{"role":"user","content":"…"}` or `{"role":"assistant","content":"…"}`
in chronological order. For example, `Show menu` uses the prior search to find the
first restaurant. An exact dish name is checked against the MCP menu before adding.

The response is `text/event-stream` with JSON in SSE `data:` records:

| Type | Fields |
|---|---|
| `text` | `delta` |
| `tool_call` | `name`, `args` |
| `tool_result` | `name`, structured `result` (up to 30 entries per top-level list) |
| `error` | `message` |
| `done` | Terminates the stream, including after a streamed error |

CORS is open. Missing, unknown and expired tokens return HTTP 401 before streaming. Login and chat enforce [request limits](../../docs/security.md).

| Action | Message |
|---|---|
| Search | `Find biryani restaurants` or `Find veg restaurants in Pune rated 4.5+` |
| View menu | `Menu of R005` or `Show menu` after a search |
| Add a dish | `Add dish D0123`, `Add first dish`, or `Add <exact dish name>` after a menu |
| View cart | `Show my cart` |
| Apply coupon | `Apply TWIGGY50` |
| View addresses | `Show addresses` |
| Review checkout | `Place order to my first address` |
| Confirm checkout | `Confirm place order to my first address` |
| Confirm a selected address | `Confirm place order to address <address_id>` |
| Track | `Track <ORD…>` with the returned order ID |

Chat checkout can review the first saved address. The checkout UI shows the cart
total and sends an explicit confirmation for the selected address. The agent
checks ownership through MCP. Above ₹2,000, the selected address flow requires
`Confirm high-value place order to address <address_id>` after the first
confirmation for that same address. Use the structured tool result for success.

Run the local tests with `.venv/bin/python -m unittest discover -s tests -v`.

When a Gemini turn fails after starting an ADD, the agent asks the user to check the cart and skips the deterministic fallback for that turn. See the [request deadlines](../../ARCHITECTURE.md).

Genie assigns a UUIDv4 at the MCP adapter for every add_to_cart invocation, including fallback calls. The adapter replaces model-provided keys before sending the request. See the [retry contract](../../docs/contracts/rest-api.md#implemented-cart-and-coupons).
