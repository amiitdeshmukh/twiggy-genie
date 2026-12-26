# REST contract

Authority: official assignment at https://indiaaiopen.acciojob.com/aiopen/. The following paths and filters are recorded in the supplied brief summary. Exact schemas, status codes and JSON errors are **pending official verification**. Colon denotes a path parameter; FastAPI implementation uses its equivalent path syntax.

The combined backend mounts these paths under `/api`. See the [deployment runbook](../deployment.md) for the catalog source order and seed.

| Method | Path | Known operation / filters |
|---|---|---|
| GET | /health | Health |
| GET | /restaurants | q, cuisine, veg, rating, max_delivery_mins, sort, limit, offset |
| GET | /restaurants/:id | Restaurant details |
| GET | /restaurants/:id/menu | q, category, veg, limit, offset |
| POST | /auth/login | Seeded demo login per Amit's supplied interface |
| POST | /cart/items | Add item |
| GET | /cart | View cart |
| PATCH | /cart/items/:id | Update item |
| DELETE | /cart/items/:id | Remove item |
| DELETE | /cart | Clear cart per Amit's supplied interface |
| POST | /cart/coupon | Apply coupon |
| GET | /addresses | List owned addresses |
| POST | /orders | Place order |
| GET | /orders | List owned orders |
| GET | /orders/:id | Own order detail |
| GET | /orders/:id/track | Track own order |

User-scoped cart, coupon, address and order operations require authentication. Official login and restaurant authentication requirements remain pending. Commerce behavior is defined in [domain rules](../domain-rules.md).

## Implemented read endpoints

- `GET /health` returns `{"status":"ok"}`.
- `GET /restaurants` returns `{"restaurants":[...],"total":...}`, with the total counted before pagination. `q` matches a substring in the name, cuisine or city. `cuisine` matches the exact cuisine. Both ignore case. `veg=true` requires at least one dish marked `veg`. `veg=false` requires zero such dishes. Omit it for either. `rating` is an inclusive minimum and `max_delivery_mins` an inclusive maximum.
- Sort options are `rating` (default, highest first), `delivery_time` (shortest first), `price_low` and `price_high` (by restaurant `price_band`). `limit` defaults to 20 and `offset` to 0.
- `GET /restaurants/{id}` returns the same restaurant object as the list, including `cuisines`, `has_veg`, `veg_only` and the ID-derived `delivery_mins`. `veg_only` requires at least one dish and every dish marked `veg`. Unknown IDs return HTTP 404 with `{"error":{"code":"not_found","message":"Restaurant not found"}}`.
- `GET /restaurants/{id}/menu` returns `{"restaurant_id":"...","dishes":[...],"total":...}` and uses the same 404 for unknown restaurants. `q` matches a dish-name substring and `category` matches an exact category, both case-insensitive. `veg=true` keeps only dishes marked `veg`. An omitted or false `veg` accepts any diet. `limit` defaults to 20 and `offset` to 0, with total counted before pagination. Each dish adds a category derived from its name. Biryani names map to Biryani, dosa and idli names to South Indian, and all others to Mains.

## Implemented login and addresses

- `POST /auth/login` accepts `{"email":"...","password":"..."}` and returns `{"token":"...","user":{"id":"...","name":"...","email":"..."}}`. Invalid credentials return HTTP 401 with `{"error":{"code":"unauthorized","message":"Invalid email or password"}}`.
- `GET /addresses` accepts the login token in `Authorization: Bearer <token>` and returns `{"addresses":[...]}` for that user. Address fields are `id`, `label`, `line`, `city` and `pincode`. Missing, expired or invalid authorization returns HTTP 401 with `{"error":{"code":"unauthorized","message":"Valid Bearer token required"}}`.

See [security](../security.md#authentication-and-authorization) for the demo token lifecycle.

## Implemented cart and coupons

All cart endpoints use the same Bearer authentication as addresses. Successful requests return the current cart with `restaurant_id`, `restaurant_name`, `items`, `coupon` and `totals`. Each line has `id` (the dish ID), `dish_id`, `name`, `price`, `qty`, `line_total` and `veg_type`. Totals contain `subtotal`, `discount`, `delivery_fee`, `gst` and `total` in rupees. An empty cart has a null restaurant ID, name and coupon, zero totals and no lines.

- `POST /cart/items` accepts `dish_id` and an integer `qty` of at least 1 (default 1). It adds to the existing quantity for the same dish. Unknown dishes return 404 and conflicting restaurants return 409 with error code `different_restaurant`.
- Optional JSON field `idempotency_key` on ADD accepts 1–64 ASCII letters, digits, underscores or hyphens. A successful ADD reserves the key for this user for five minutes. Replays return HTTP 200 with the current cart, including later edits or an empty cart after checkout. Failed adds leave the key available. Use a fresh key per intentional add. Omitting it retains additive behavior.
- `GET /cart` reads the cart. `PATCH /cart/items/{item_id}` sets an integer `qty` of at least 0, with 0 removing the line. `DELETE /cart/items/{item_id}` removes a line. Both item mutations return 404 for a missing line. `DELETE /cart` clears the cart.
- `POST /cart/coupon` accepts `code` and replaces the active coupon. Whitespace and case are normalized. Unknown or ineligible codes and empty carts return 422. Previously redeemed codes return 409. See [pricing and eligibility](../domain-rules.md#cart-and-pricing).

## Implemented orders and tracking

All four endpoints require the same Bearer token as cart and addresses. These shapes follow Amit's supplied checkout contract.

- `POST /orders` accepts `{"address_id":"A001"}` and returns the order with HTTP 201. An order has `id` (an `ORD` prefix followed by a short random ID), `user_id`, `restaurant_id`, `restaurant_name`, `items`, `totals`, `coupon`, `address`, `status`, `placed_at` (Unix epoch seconds) and `eta_mins`. It snapshots cart pricing and the owned address. A missing or foreign address returns 404. An empty cart or closed restaurant returns 422.
- `GET /orders` returns `{"orders":[...]}` scoped to the caller, newest first. `GET /orders/{id}` returns the caller's order snapshot. Unknown and foreign orders return 404.
- `GET /orders/{id}/track` returns `order_id`, `status`, `eta_mins`, `placed_at` and `timeline` with reached `{status, at}` entries (epoch seconds). It uses the same ownership check. See [domain rules](../domain-rules.md#addresses-ordering-and-tracking) for tracking and ETA.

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
