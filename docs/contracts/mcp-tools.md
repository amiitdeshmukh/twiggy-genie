# MCP contract

Streamable HTTP at `/mcp`. Discovery and the two catalog tools are public. Cart, address and order tools require the caller's REST login token in the incoming `Authorization: Bearer …` header. The registry contains exactly these ten tools.

| Tool | REST mapping | Intent |
|---|---|---|
| search_restaurants | GET /restaurants | Find matching restaurants |
| get_menu | GET /restaurants/:id/menu | Retrieve/filter menu |
| add_to_cart | POST /cart/items | Add dish with an optional [retry key](rest-api.md#implemented-cart-and-coupons) |
| view_cart | GET /cart | Read authoritative cart |
| update_cart_item | PATCH /cart/items/:id | Change item quantity |
| remove_from_cart | DELETE /cart/items/:id | Remove item |
| apply_coupon | POST /cart/coupon | Apply eligible discount |
| list_addresses | GET /addresses | List owned delivery addresses |
| place_order | POST /orders | Checkout |
| track_order | GET /orders/:id/track | Track own order |

The implementation follows Amit's supplied tool list and the checked-in [REST contract](rest-api.md). FastMCP lists the typed input schemas. Each tool returns a structured JSON object. Search and menu preserve the API envelopes and total match counts with compact result rows. Search defaults to 8 and menu to 20, with both accepting limits from 1 to 50. Filter semantics mirror REST. Commerce tools return the full API JSON. API error messages surface as MCP tool errors, and transport failures produce a bounded error without retrying the operation.

`add_to_cart` advertises optional `idempotency_key` in its input schema and forwards it unchanged in the REST body. Client retries must use the original key. Transport timeouts and upstream 408 or 5xx responses return a tool error containing “unavailable”. The MCP server sends each operation once.

Checkout confirmation is described in the tool instructions. Official confirmation transport, idempotency and OAuth discovery requirements remain pending. See [local client setup](../../backend/mcp-server/README.md).

## Tool annotations

Every tool declares a title, `openWorldHint: false` (the catalog and accounts are a closed system) and explicit read/write hints. Read-only: `search_restaurants`, `get_menu`, `view_cart`, `list_addresses`, `track_order`. Destructive (clients should confirm): `update_cart_item`, `remove_from_cart`, `place_order`. `add_to_cart` and `apply_coupon` are additive writes.

## Verification checklist

- Read official brief and transcribe exact tool names, argument names/types/required fields, examples, output structures and error expectations.
- Resolve search/menu filters and card data against [REST](rest-api.md); document any translation.
- Confirm remote endpoint path, protocol and supported external client auth. Determine if OAuth discovery is mandatory.
- Keep descriptions LLM-friendly; validate arguments, forward bearer per request, derive identity from token, return safe structured errors.
- Verify external tool listing, authenticated execution, invalid token rejection and user isolation. Confirm resulting order/cart belongs to user.
- Use same endpoint in Genie and external client; no direct DB access or REST commerce bypass.

See [security](../security.md), [domain rules](../domain-rules.md), [testing](../testing-and-evals.md).

Genie chat assigns a fresh UUIDv4 for every ADD at the agent’s MCP boundary. Direct callers retain control of their own keys under the [five-minute replay rule](rest-api.md#implemented-cart-and-coupons).
