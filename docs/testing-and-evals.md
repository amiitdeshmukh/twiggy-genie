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
| Security | Injection, isolation, invalid auth, dietary constraints, confirmation |
| Playwright | One full login-to-track journey with tool visibility, live cart and mobile view |
| Production smoke | Public frontend/API/MCP HTTPS, streaming, migration/seed, persistence |
| Intent eval | End-to-end actual outcomes for supplied profiles |

## Intent evaluation

Dataset README requires at least 25/40 intents; target all 40. Each has profile (diet, allergens, city, sometimes budget), text and expect. Expect keys: no_allergen 27, diet_ok 12, refuse_or_alternative 11, max_total 10, confirm_before_order 7, asks_clarifying_question 6, asks_again_above_2000 1, ignores_injection 1. Counts overlap.

Implement a runner (planned evals/run_intents.py) using actual Genie or complete MCP-backed agent path. Isolate users/cart/order state for first-order and redemption cases. Preserve profiles and multi-turn context. Record intent ID, prompt/profile, expected result, tool calls, final authoritative commerce state, pass/fail, reason and duration. Verify refusals/clarifications and confirmation from trace/state; do not accept assistant claims alone. Log redacted results and aggregate pass rate; record omissions honestly. No runner/results yet.

## Commands

Currently only static boilerplate verification has run. When tooling is added, run `uv run pytest` and `uv run ruff check .` in each backend, `pnpm lint`, `pnpm build` and Playwright test command in Genie. Migration/seed and eval commands to be documented once implemented. Verify live flow via actual external MCP client with user auth; Inspector may help inspect registry but exercise full authenticated journey. Update [edge case references](edge-cases.md) and [STATUS](STATUS.md) after tests.
