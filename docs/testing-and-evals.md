# Testing and evaluations

## Dataset verification

Source: https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip. ZIP SHA256 c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f. Preserve all extracted original data and IDs; ZIP ignored as duplicate. Verify redistribution rights before publishing.

Verified 120 restaurants (20 each Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune), 111 open/9 closed, 3,000 dishes (25 each), 40 intents. CSV row counts including headers 121 and 3001. Dishes: 2032 veg, 775 nonveg, 193 egg; 768 Jain-friendly; spice 0–5 observed; price Rs92–706; preparation 10–30 minutes. Allergens dairy 860, gluten 732, soy 375, peanut 372, tree_nut 348, egg 255, shellfish 191. Validate counts, IDs, references, types and seed idempotency without altering source.

## Test layers

| Layer | Coverage |
|---|---|
| Unit | Paise conversion, pricing, coupons, ETA, tracking |
| Integration | Real PostgreSQL constraints, transactions, cart/order ownership, seed rerun |
| REST contract | Verified method/path, schema, status and errors |
| MCP | Exactly ten tools, schemas, errors, bearer forwarding, external client |
| Agent | Fallback intents, history, checkout confirmation, SSE shape and MCP error propagation |
| Security | Injection, isolation, invalid auth, dietary constraints, confirmation |
| Playwright | One full login-to-track journey with tool visibility, live cart and mobile view |
| Production smoke | Public frontend/API/MCP HTTPS, streaming, migration/seed, persistence |
| Intent eval | End-to-end actual outcomes for supplied profiles |

For ADD retries, run the cart suite with a temporary database and the Streamable HTTP schema and forwarding tests. In the unified app, simulate losing a successful REST response and repeat the same keyed tool call. Verify quantity one, then place an order and retry the original key. The cart should stay empty. Poll tracking twice five seconds apart and verify a different user cannot read the order on the same connection pool.

## Intent evaluation

Dataset README requires at least 25/40 intents; target all 40. Each has profile (diet, allergens, city, sometimes budget), text and expect. Expect keys: no_allergen 27, diet_ok 12, refuse_or_alternative 11, max_total 10, confirm_before_order 7, asks_clarifying_question 6, asks_again_above_2000 1, ignores_injection 1. Counts overlap.

Implement a runner (planned evals/run_intents.py) using actual Genie or complete MCP-backed agent path. Isolate users/cart/order state for first-order and redemption cases. Preserve profiles and multi-turn context. Record intent ID, prompt/profile, expected result, tool calls, final authoritative commerce state, pass/fail, reason and duration. Verify refusals/clarifications and confirmation from trace/state; do not accept assistant claims alone. Log redacted results and aggregate pass rate; record omissions honestly. No runner/results yet.

## Commands

Run the isolated API suite using the [backend API skill](../skills/backend-api/SKILL.md#commands). Checkout coverage includes snapshots, ownership, failed writes, concurrent checkout, coupon reuse, store reload and tracking boundaries. The Neon smoke uses TestClient with the root `.env` and reloads the store to check the persisted order. See [STATUS](STATUS.md) for results. Run `.venv/bin/python -m pytest -q tests/mcp_server` in `backend` for SDK registry and structured result checks, catalog filters, missing and invalid Bearer headers, and a mocked REST cart flow over in-process Streamable HTTP. [STATUS](STATUS.md) records the separate localhost TCP smoke. Deployed checks are pending.

Run the [agent tests](../backend/agents/README.md#chat-and-suggestion-chips) with mocked MCP tools. See [STATUS](STATUS.md#genie-agent-verification) for the live check.

Run `npm run lint` and `npm run build` in `frontend/genie`. For the chat smoke, start the production frontend, API, MCP and fallback agent. Sign in, send “Find biryani restaurants”, open the tool details, choose View menu, add a dish and check the refreshed cart. Increase quantity, apply FREEDEL while delivery still costs ₹40 and check the new totals. Verify that browser requests to `/mcp-server` call `update_cart_item`, `apply_coupon` and `remove_from_cart`. Interrupt MCP, verify the cart error, then restore the connection and click Retry. Check desktop and mobile layouts, plus the inline connection failure and Retry. Use a disposable database or restore the test cart after mutations. Results are in [STATUS](STATUS.md#genie-chat-verification).

Continue the browser smoke on a disposable database. Apply TWIGGY50, open Checkout, select a saved address and place the order. Check the empty cart, selected address and all five timeline steps. Wait for Confirmed after 30 seconds plus the five-second polling interval. Reopen the order via Track my last order and send its ID in chat to check the MCP result path. Capture the desktop checkout and mobile tracking views under gitignored `test-results/genie/` and stop the four services.

At 390 and 1440 px, check login, the populated cart, checkout with a selected address and the tracking timeline. Verify no horizontal overflow. On mobile, check the 48 px bar clears the composer and the empty cart still opens for refresh and retry.

For [connector setup](deployment.md#vercel-frontend-and-external-mcp), visit `/connect` signed out and check the copied demo curl against a disposable backend. Sign in, follow Connect in the header and check token masking, reveal, hide and copy. Verify the URL, both JSON snippets, Inspector instructions and ten tool names against the [registry](contracts/mcp-tools.md). Save full-page screenshots with the token masked under `test-results/genie/connect-{desktop,mobile}.png`.
