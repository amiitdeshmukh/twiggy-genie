# MCP contract

Remote Streamable HTTP with per-user Bearer/OAuth authentication. Must connect from a real external MCP client. Exactly these ten tools, no registry additions without verified brief changes.

| Tool | REST mapping | Intent |
|---|---|---|
| search_restaurants | GET /restaurants | Find matching restaurants |
| get_menu | GET /restaurants/:id/menu | Retrieve/filter menu |
| add_to_cart | POST /cart/items | Add dish |
| view_cart | GET /cart | Read authoritative cart |
| update_cart_item | PATCH /cart/items/:id | Change item quantity |
| remove_from_cart | DELETE /cart/items/:id | Remove item |
| apply_coupon | POST /cart/coupon | Apply eligible discount |
| list_addresses | GET /addresses | List owned delivery addresses |
| place_order | POST /orders | Checkout |
| track_order | GET /orders/:id/track | Track own order |

Current MCP boilerplate registers zero tools. Exact argument/output schemas, structured result format, tool errors, whether/how confirmation and idempotency are represented, and authentication discovery are **pending official verification**. No fabricated final shapes.

## Verification checklist

- Read official brief and transcribe exact tool names, argument names/types/required fields, examples, output structures and error expectations.
- Resolve search/menu filters and card data against [REST](rest-api.md); document any translation.
- Confirm remote endpoint path, protocol and supported external client auth. Determine if OAuth discovery is mandatory.
- Keep descriptions LLM-friendly; validate arguments, forward bearer per request, derive identity from token, return safe structured errors.
- Verify external tool listing, authenticated execution, invalid token rejection and user isolation. Confirm resulting order/cart belongs to user.
- Use same endpoint in Genie and external client; no direct DB access or REST commerce bypass.

See [security](../security.md), [domain rules](../domain-rules.md), [testing](../testing-and-evals.md).
