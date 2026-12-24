# REST contract

Authority: official assignment at https://indiaaiopen.acciojob.com/aiopen/. The following paths and filters are recorded in the supplied brief summary. Exact schemas, status codes and JSON errors are **pending official verification**. Colon denotes a path parameter; FastAPI implementation uses its equivalent path syntax.

| Method | Path | Known operation / filters |
|---|---|---|
| GET | /health | Health |
| GET | /restaurants | q, cuisine, veg, rating, max_delivery_mins, sort, limit, offset |
| GET | /restaurants/:id | Restaurant details |
| GET | /restaurants/:id/menu | q, category, veg |
| POST | /cart/items | Add item |
| GET | /cart | View cart |
| PATCH | /cart/items/:id | Update item |
| DELETE | /cart/items/:id | Remove item |
| POST | /cart/coupon | Apply coupon |
| GET | /addresses | List owned addresses |
| POST | /orders | Place order |
| GET | /orders | List owned orders |
| GET | /orders/:id | Own order detail |
| GET | /orders/:id/track | Track own order |

User-scoped cart, coupon, address and order operations require authentication. The login endpoint is absent from the recorded list; resolve from official brief before adding an interface. Restaurant endpoint auth requirements also need verification. Commerce behavior is defined in [domain rules](../domain-rules.md).

## Implemented read endpoints

- `GET /health` returns `{"status":"ok"}`.
- `GET /restaurants` returns `{"restaurants":[...],"total":...}`, with the total counted before pagination. `q` matches a substring in the name, cuisine or city. `cuisine` matches the exact cuisine. Both ignore case. `veg=true` requires at least one dish marked `veg`. `veg=false` requires zero such dishes. Omit it for either. `rating` is an inclusive minimum and `max_delivery_mins` an inclusive maximum.
- Sort options are `rating` (default, highest first), `delivery_time` (shortest first), `price_low` and `price_high` (by restaurant `price_band`). `limit` defaults to 20 and `offset` to 0.
- `GET /restaurants/{id}` returns the same restaurant object as the list, including `cuisines`, `has_veg`, `veg_only` and the ID-derived `delivery_mins`. `veg_only` requires at least one dish and every dish marked `veg`. Unknown IDs return HTTP 404 with `{"error":{"code":"not_found","message":"Restaurant not found"}}`.

## Verification checklist

For each endpoint transcribe exact required method/path, authentication, parameters/defaults, field names and types, examples, units, pagination if required, success and failure status codes, JSON error shape, and relevant business-rule mapping. Record official source and verification date. Cover these specifics:

- Search semantics, sort values, rating and ETA filters, city and vegetarian semantics.
- Menu category/description mapping because dataset lacks both dish fields.
- Cart item identifier, quantity bounds, update/delete behavior and totals fields.
- Coupon codes, eligibility and totals/error representation.
- Login format, token issuance/expiry and evaluator accounts.
- Address selection, order confirmation, idempotency transport, snapshot and tracking shapes.
- Ownership and closed-restaurant errors.
- Health response.

Do not invent required schemas. Add contract tests against verified interfaces and align [MCP](mcp-tools.md).
