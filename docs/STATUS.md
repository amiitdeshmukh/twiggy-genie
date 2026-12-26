# Project status · 24 December 2026 IST

Twiggy Genie is implemented and **deployed live**: Genie on Vercel at https://twiggy-genie-ten-alpha.vercel.app, backend (REST `/api`, MCP `/mcp`, agent `/agent`) on Render free tier at https://twiggy-backend-1nuu.onrender.com, database on Neon. The full ordering journey was verified against the live URLs on 24 December 2026 (below). Render free tier sleeps when idle, so the first request after a quiet period can take ~30-60 seconds. The [public GitHub repository](https://github.com/amiitdeshmukh/twiggy-genie) was verified via an unauthenticated read of `main`. The assignment dataset is ignored and absent from tracked files.

## Verified live (24 December 2026)

| Area | Evidence |
|---|---|
| Frontend | Vercel project `twiggy-genie` (personal account), root `frontend/genie`, production env pointing at the Render backend. Production build passed; `/` and `/connect` return 200. |
| Backend | Render Blueprint service `twiggy-backend` (free plan). `GET /api/health` returns `{"status":"ok"}`; catalog total is 120 restaurants from Neon. |
| Live journey | Priya test account: login, biryani search (21 matches), menu, add 2 x Gulab Jamun, FREEDEL coupon (delivery Rs 40 -> 0, total Rs 392.70), saved address, order placed (201, PLACED), tracking advanced PLACED -> CONFIRMED -> PREPARING on the simulator. Demo login also verified through the Vercel frontend proxy. Note: demo already redeemed TWIGGY50 and Priya redeemed FREEDEL during verification; each coupon is once per user, so Priya still has TWIGGY50/FIRSTORDER and demo still has FREEDEL/FIRSTORDER. |
| MCP live | Streamable HTTP `initialize` + `tools/list` returned exactly the ten required tools; authenticated `view_cart` and `search_restaurants` calls returned structured results; unauthenticated `view_cart` returned a tool error, not a crash. External-client (Claude/Cursor/Inspector) connection still to be recorded. |
| Agent live | Gemini key set in Render env 24 Dec evening (free tier, personal account); default model is `gemini-3.5-flash-lite` because `gemini-2.5-flash` returns 404 "no longer available to new users" for new keys. Real Gemini turns verified live 24 Dec ~19:45 IST: "Can you orderbiryani for me?" (search_restaurants Biryani, natural reply), "I had a long day, suggest something comforting but not too heavy" (Healthy + South Indian searches), "something sweet" (Desserts search + menu checks naming real dish prices). Any Gemini failure (quota/model/503) now falls back invisibly to the deterministic agent; `/agent/health` reports mode and the last sanitized Gemini error. Fallback also verified live 24 Dec evening: "Can you orderbiryani for me?" and "order biryani for me" return Biryani picks; "biryani under 300" names real dishes under budget; "veg dinner for 2", "something sweet", "spicy chinese", "healthy lunch under 250", offers, nonsense and "yes" follow-up all answer relevantly with no internal search logic exposed. |
| UI | Live desktop login and `/connect` screenshots reviewed: warm off-white/burnt-orange, DM Sans, premium minimal, no fake food photos. Mobile login overflow found in screenshot review and fixed before submission. |

## Verified locally

[Genie shell and chat](design-reference.md) passed local Chrome layout checks at 320, 390, 1024 and 1440 px with mocked chat and cart responses. Visual review is pending.

| Area | Evidence |
|---|---|
| Design v3 (24 Dec) | Amit rejected v1 (beige tiles, "Bull shit design!") and v2 (photo clone with loading void, "Still feels like slop!!!"). V3 is agent-first and compact: 48px header, sticky agent bar with example cravings, slim dashed offer line, one chip row, dense restaurant list rows starting above the fold, skeleton loading, bottom nav with cart badge, cart bar only with items. Screenshot-gated at true 390x844 (loaded + loading + sweet thread) and 1440 desktop, local and live; see [design reference](design-reference.md). |
| Genie screens | Local webpack build and lint passed with the existing PostCSS warning. Chrome at 390 and 1440 px checked login, both connector session states, cart, address selection, checkout and tracking with simulated responses. The 48 px bar cleared the composer, including at 844 × 390. Hosted review is pending. |
| Catalog and cart | Chrome at 390 and 1440 px passed with mocked agent and MCP responses. Long names, expanded JSON, menu, add, retry, quantities, coupons, delivery progress, removal and checkout opening fit both layouts. Lint passed with the existing PostCSS warning and the webpack build passed. |
| Backend suites | 29 REST, four MCP and 19 agent tests passed. Fallback agent handles glued words ("orderbiryani"), typos, veg/budget/people constraints (budget checked against real menu prices), honest no-match replies, and follow-ups ("yes", "add that"). |
| Neon | The configured database was seeded twice with 120 restaurants and 3,000 dishes. A DB-only catalog read matched original IDs and dish-to-restaurant links. A fresh store load after checkout found the order, empty cart and persisted coupon redemption. |
| Unified backend | Re-run on localhost with disposable SQLite: manifest, both health checks, 120 restaurants from local dataset files, demo login, ten MCP tools, authenticated cart read and fallback SSE. A prior smoke accepted a simulated Render hostname and rejected an untrusted Origin with 403. |
| Frontend | Production webpack build passed after Turbopack could not bind its worker port. Lint passed with one existing PostCSS warning. Headless Chrome passed the [MCP cart smoke](#genie-chat-verification). |
| Genie connector | Webpack production build and lint passed with the existing PostCSS warning. Chrome checked the header round trip, demo login (HTTP 200), token controls, client snippets and ten tools at widths from 320 to 1440 px. External clients still need hosted verification. |

### Genie agent verification

Fallback search, menu and cart ran through the local MCP server. Mocked chat tests verified craving filters, pizza and burger alternatives, broader retries and ranked replies. The Gemini prompt shares the craving table. Live Gemini inference verified 24 Dec evening (above); hosted craving checks verified the same day.

### Genie chat verification

Headless Chrome ran against Next.js, the fallback agent, FastMCP and REST with disposable SQLite. After demo sign-in and a chat add, quantity + took Mutton Biryani from ₹340.30 to ₹600.60. Returning to one item and applying FREEDEL removed ₹40 delivery and brought the total to ₹300.30. Browser traces showed `view_cart`, `update_cart_item`, `apply_coupon` and `remove_from_cart` at `/mcp-server`, zero direct cart REST calls and a 404 on the retired cart URL.

Retry refreshed the cart after a simulated connection failure. Mobile checkout and tracking through Confirmed exercised `list_addresses` and `track_order`. An invalid token signed the user out. The flow passed with default stateless JSON and again with stateful SSE, closing all 18 browser sessions.

## V5 dark redesign (26 December) · live

Amit delegated the choice: dark theme (near-black, warm white, amber), large Home headline, one big photo for the top restaurant, restaurant photos kept, no photos on menu rows. Published to the live Vercel site from the working tree with the CLI; **not committed**. Vercel is linked to GitHub, so a push to `main` without these changes would restore the old UI. Rollback: Vercel deployment `dpl_9tWcSqEBCW8VRgWw8GWq4qNTnUSD`.

Lint (one existing warning) and the production build passed; screens were checked at 390x844 with simulated private calls. On the live site, search and menu calls succeeded. Live sign-in, cart, checkout, tracking and Genie chat were not exercised. The backend is unchanged and still the pre-24-hour-token version.

A new logo (a wisp rising from a bowl), favicon, home-screen icon and tab icons were published afterwards the same way; the live page serves both icon files. The logo was drawn as SVG, not in Figma: the connected Figma account is a college account, which the personal-accounts rule excludes.

Home shows only the cuisine tabs the delivery city has (Bengaluru has no Biryani, Seafood or Healthy places), and the headline counts all open places rather than the filtered list. Published and checked live with simulated private calls: every visible tab returned places. Genie chat and its starter suggestions are still not limited to the city.

Genie-first redesign published: Genie box on Home, highlighted Genie button, city-based suggestions and a fluid type scale. Cravings from the Home box and suggestions are sent with "in <city>" appended; text typed inside the chat is sent unchanged, so chat search is city-limited only for the former. Checked at 390px and a 1280px frame with simulated private calls; live Genie replies were simulated.

## Remaining before submission

1. Confirm the target Neon database is seeded, then deploy the Render Blueprint and verify backend health and catalog counts. Follow the [exact dashboard steps](deployment.md#render-backend).
2. Configure a server-side Gemini key and verify a real model turn. Verify keyless fallback separately.
3. Deploy Genie on Vercel with the live API, MCP and agent URLs. Run the hosted sign-in-to-tracking journey, check mobile and persistence across a backend restart, and verify Bearer MCP from an external client. Follow the [frontend and MCP steps](deployment.md#vercel-frontend-and-external-mcp).
4. Run the [intent evaluations](testing-and-evals.md#intent-evaluation) and record actual results. Container build and hosted smoke evidence are pending.
5. Submit the repository and verified live links on **Saturday, 26 December, evening IST**. Sunday, 27 December is contingency before 23:59 IST.
6. Prepare the 20-minute walkthrough. Rehearse the flow, explain the auth and checkout boundaries, and practice debugging and making a small change.

See [AI usage](ai-usage.md) for attribution and [AGENTS.md](../AGENTS.md) for the maintenance workflow.

## UI formatting audit (24 Dec evening)

Amit caught literal markdown (`**North Indian**`) in a Gemini reply, a white
void under the thread, and no next actions. Full end-to-end audit at 390x844
and 1440 (login, home loaded/loading, thread, menu, add, cart, coupon
error/success, checkout, tracking, orders, connect, empty cart) found and
fixed: markdown rendering via react-markdown (streaming-safe), contextual
suggestion chips under the latest reply, thread scroll landing on the new
question with a solid sticky Browse bar, ₹ formatting (₹286, paise ₹300.30),
human coupon errors (no raw "Error executing tool …"), coupon chips that
apply on tap, zero-discount row hidden, catalog headings, internal tool
args hidden, compact login on muted canvas, Connect page wrapping.
Gemini prompt tightened (short replies, search comfort picks for vague or
emotional asks instead of listing cuisines); fallback does the same
deterministically. Screenshot-verified local against the live backend, then
live after deploy.

## Speed, motion, bottom composer (24 Dec late)

- Agent: one `search_restaurants` (limit 5) for picks, `get_menu` only on explicit menu/dish/budget ask, max two tool rounds; MCP tool schemas cached per token (10 min); instant SSE `status` event; history trimmed. Warm first text ~1.7–2.4s typical (was ~3–7.5s with menu rounds); free-tier Gemini variance/503s remain, fallback covers invisibly, including when Gemini dies after tool cards but before text. Note: `thinking_budget`/temperature/max-token params are rejected by gemini-3.5-flash-lite (400) — do not re-add.
- Genie UI: Ask Genie composer docked at bottom (stack: content / cart bar / composer / bottom nav; desktop bottom of main column, cart rail unchanged), visualViewport height so it rides above the iOS keyboard. Working phrases tied to real tool state rotate ~1.2s until first text. Motion package: sliding nav/filter indicators, home↔thread slide, row/chip stagger, ADD→Added morph, cart bar slide-up + count bump, sheet/dialog entrances, tracking progress + pulsing stage, login entrance, press scale; `prefers-reduced-motion` respected.

## Cold-start self-heal (25 Dec 00:47)
Amit hit "Couldn't load restaurants" + "Check cart" bar on a sleeping Render
backend. Root cause: 20s MCP client deadline and 10-20s proxy timeouts vs a
30-60s Render wake, no retry, and the warm ping fetched /agent/health which
404'd on Vercel (no rewrite) so it never woke anything. Fixes: proxy/client
timeouts raised (75s/60s, maxDuration 60), /agent/health rewrite added, warm
ping on app mount + login + return-after-10min-idle, idempotent initial loads
(feed, cart, orders, addresses, login) auto-retry with backoff ~85s behind
skeleton + rotating waking phrases, error+Retry only after exhaustion,
localStorage stale-while-revalidate feed cache with "Updating…", cart bar
only when cart known non-empty, agent ask retries once with waking phrases.
Simulated cold start (502 proxy): waking phrase at 3s, feed self-healed at
32s, cached reload instant, dead backend errored only at ~80s. Render free
sleep remains — wake before evaluation still advised, app now self-heals.

## Clean multi-screen restructure + direct MCP taps (25 Dec 10:14)

Amit: ADD went as a chat prompt, tool activity showed raw JSON, UI "too
clumsy and too filled up" — "Make different screens for different things /
super clean / Think like steve jobs". Restructure: Home (browse only, one
Ask-Genie pill, one category row), Menu (own screen), Genie (own chat
screen/tab, composer + suggestions only there), Cart, Checkout and Orders
as own screens; bottom nav Home/Genie/Orders/Cart with badge; cart bar only
on Home/Menu when items exist; Connect quiet in header. Removed: offer
strip, craving+filter chip duplication, dashed ticket clutter, cart sheet,
checkout/tracking dialogs, composer-on-every-screen.
Architecture point for walkthrough: **UI taps = direct MCP calls, agent only
for chat.** ADD/stepper/remove, coupon, checkout `place_order`, menu
`get_menu`, feed `search_restaurants`, cart `view_cart`, tracking
`track_order` all call the same MCP server from the frontend — no REST
bypass, no LLM prompt, no thread message or composer spinner for taps.
Optimistic stepper + toast ("Added Prawn Curry") in ~20ms; cart mutations
serialized so rapid +/- taps cannot race. Tool activity is one subtle line
per turn ("Searched Biryani · 5 places · via MCP") expanding to human
key-value rows with the tool name as a small mono label; DOM checked free of
`"restaurant_id"`, `Arguments`, `{}`, snake_case field names. ADD/stepper:
solid white pill, green bold, shadow, fully opaque over seafood photos.
Verified 390x844 + 1440 screenshots of every screen (login, home, menu,
menu+added, cart, coupon error, checkout, Genie empty/thread/tool details,
orders, desktop home/genie/cart), live-backend e2e browse -> menu -> add ->
qty +/- -> cart -> coupon tap (already-used human error) -> checkout ->
Genie "orderbiryani" -> orders. Coupon state after verification: demo only
FIRSTORDER left (TWIGGY50 + FREEDEL consumed earlier); Priya TWIGGY50 +
FIRSTORDER left — reset redemptions or add a fresh evaluator login before
submitting.

## Session security and request limits · local only

31 API, 21 agent and 4 MCP tests passed with the existing environments and temporary SQLite. The combined app rejected unknown and expired sessions before calling the mocked turn and accepted a valid login. API lock check passed. Existing sessions require sign-in on rollout. Hosted Neon checks remain pending.

## Singapore configuration and connection reuse · local only

32 API, 21 agent and 4 MCP tests passed. Mocked Psycopg covered reuse, idle recovery, failed writes and no replay. The combined app startup and shutdown smoke passed. Local YAML parsing confirmed one free web service in Singapore. Render region, free capacity, Blueprint sync and live database behavior are unverified.

## UI redesign (26 Dec night) · local only, awaiting Amit's phone review

Frontend only. Fixed the Genie tab using half its height and menus showing 20 of 25 dishes. The menu groups versions into one dish with an options sheet and adds search and a veg toggle. Home shows the delivery address's city with search and sort. Cart offers explain each code, and tracking leads with the arrival time. See [design reference](design-reference.md#v4-direction-26-december).

Lint (one existing PostCSS warning) and the webpack production build passed. Screens were checked at 390x844, and Home width at 320, on a local dev server with real public search and menu calls and simulated cart, address, order and chat responses. Desktop appearance, the live cart/checkout journey and a phone check remain pending.

Follow-up fixes, same night: closed restaurants are marked, sorted last and cannot be added from; adding from a second restaurant offers to start a new cart; a typed coupon code works again; Genie menus group versions like the menu screen; one MCP handshake per sign-in makes each tap a single request; server rejections are no longer retried; tracking pauses in a hidden tab; rate-limit and token-expiry messages match the new backend limits. Checked with mocked writes at 390x844.

Open, needs backend: per-user tables instead of one state row (one process only today), more than two accounts, and city-limited Genie search. Open decision: recent orders and login still use REST because MCP has no tool for them.

## ADD idempotency key · backend implemented locally, deployment pending

Each ADD tap sends MCP `tools/call` `add_to_cart` with `arguments.idempotency_key` (string; a UUID on HTTPS and localhost, four random numbers joined by `-` on plain-HTTP LAN). It is not an HTTP header.

The frontend re-sends once with the same key after a timeout, dropped connection, 5xx or "Twiggy API is unavailable", **only when `tools/list` shows `idempotency_key` on `add_to_cart`**. Until then nothing is re-sent, so deploy order does not matter.

The REST API and MCP tool now accept the same optional key. Each successful keyed ADD saves the key and cart together. A repeat by that user within five minutes returns the current cart even after checkout or restart. Unkeyed calls remain additive. See the [REST contract](contracts/rest-api.md#implemented-cart-and-coupons).

Local verification used temporary SQLite and the combined server. The 35 API, 6 MCP and 22 agent tests passed. Eight simultaneous same-key requests produced quantity one. In a loopback HTTP smoke, the first REST response was discarded after commit. Retrying through Streamable HTTP MCP returned quantity one. The SDK listed ten tools. Checkout succeeded and a late retry left the cart empty. Two tracking polls 5.2 seconds apart reused one REST TCP connection. An invalid Bearer failed on the same pool. Hosted Neon and browser checks remain pending.

## Storage migration decision

Deferred before submission. No isolated PostgreSQL target or local PostgreSQL server was identified for rollback rehearsal. Keep a single worker. Before cutover, rehearse a copy of both accounts including sessions, carts, orders, redeemed coupons and ADD keys. Prove parallel adds, competing checkout and unique coupon redemption across two processes, then verify rollback after post-migration writes. The old state row alone would miss new purchases after cutover.

## Account and user rate limits · local verification

Removed the peer IP buckets from login and chat. A second account can log in and use chat through the same proxy while the first is limited. Changing forwarding headers cannot restore a depleted account. 35 API, 22 agent and 6 MCP tests passed locally.

## Agent-owned ADD keys and five-minute retries · local verification

36 API, 23 agent and 6 MCP tests passed locally. The installed MCP adapter sent distinct UUIDv4 values for three simultaneous adds with repeated and omitted model keys. SQLite tests checked legacy key conversion, restart and expiry. The sign-in lifetime stays at 24 hours. Hosted rollout is pending.

## External MCP client proof and tool labels · live (26 December)

All ten tools now declare a title, `openWorldHint: false` and explicit read-only or destructive hints ([contract](contracts/mcp-tools.md#tool-annotations)); commit `7317c74`, deployed to Render.

Client: **Codex CLI 0.166.0** (signed in with ChatGPT), Streamable HTTP to `https://twiggy-backend-1nuu.onrender.com/mcp`, demo account Bearer from `POST /api/auth/login`, run with `codex exec --ignore-user-config -s read-only` in an empty folder. Tools approved per server with `default_tools_approval_mode="approve"`.

Steps and results: `view_cart` → `remove_from_cart` ×2 → `search_restaurants` (North Indian, rating 4) → `get_menu` (R073, veg) → `add_to_cart` (D1803) → `update_cart_item` (qty 2) → `view_cart` → `apply_coupon` FIRSTORDER (₹571.20 → ₹492.45) → `list_addresses` → `place_order` → `track_order` (ORDD339B9EA8B22, PLACED, ETA 21 min; later DELIVERED). Another user's token got "Order not found"; an invalid token got "Valid Bearer token required".

Side effect: the demo account has now used all three coupons; reset before submission.

## Layered architecture, dead-code cleanup & OAuth 2.1 connect · deploying (27 December)

- **Backend layered refactor:** split into `core/` (`config.py`, `errors.py`), `db/` (`connection.py`, `store.py`, `data.py`), `schemas/`, `services/` (`pricing.py` with data-driven `COUPON_RULES`, `auth_service.py`, `catalog_service.py`, `cart_service.py`, `order_service.py`, `oauth_service.py`), thin `api/` routers, `mcp_server/`, and `agents/` (with table-driven `fallback/`). Deleted `railway.json`, leftover `test-results/`, `.uv-cache/`, and empty `frontend/genie/public/`.
- **Frontend refactor:** extracted `hooks/` (`use-cart`, `use-delivery-address`, `use-keyboard-viewport`) and `components/{layout,screens,chat,food,ui}/`; shrunk `app/page.tsx` from 380 to 132 lines with zero UX change.
- **OAuth 2.1 plugin connect (Slice D):** wired `mcp` SDK `OAuthAuthorizationServerProvider` with RFC 9728 protected-resource metadata (`/.well-known/oauth-protected-resource` + `/mcp`), RFC 8414 authorization-server metadata, `401` + `WWW-Authenticate` challenge, Dynamic Client Registration (`POST /register`), PKCE `S256`, HTML login + consent screen (`/oauth/consent`), refresh token rotation, SHA-256 hashed token storage, and `GET/DELETE /api/auth/connections` for Connected apps revocation. Legacy Bearer login tokens keep working as fallback.
- **Non-developer `/connect` UI:** interactive clickable 3-step wizard for ChatGPT, Claude, and Cursor using the public HTTPS endpoint, Connected apps with Revoke, and tabbed developer config under collapsed Advanced.
- **Verified locally:** 70 backend tests (32 subtests), 104-request behavioral replay, frontend `tsc --noEmit`, `eslint` (0 errors), and `next build --webpack`.

## Signup, live OAuth proof & load test (27 December)

- **Real signup (`POST /api/auth/signup`):** creates users with salted `scrypt` password hashes and a custom Home delivery address (city + street + pincode). Removed "Try a demo account" buttons from the login UI and OAuth consent page; seeded test accounts remain active on the backend for evaluators.
- **Login rate limit:** raised `LOGIN_RATE_LIMIT_PER_MIN` from 12 to 30 so evaluators sharing the demo account do not hit 429s.
- **Live OAuth 2.1 proof:** both **Claude** and **ChatGPT** connected to `https://twiggy-backend-1nuu.onrender.com/mcp` via automatic DCR + PKCE `S256`. Claude placed live order `ORD37FB85EFB4AB` (Biryani Express 31, Gulab Jamun, ₹236.35), verified tracking in live Genie Orders, and both apps appear under Connected apps with Revoke.
- **Live load test (~9,000 requests, zero 5xx):** REST reads ~41 req/s (p95 3.7s at 100 concurrent, 0 errors); cart writes ~5.4 req/s (p50 1.76s at 10 concurrent due to single-row JSON rewrite; totals exact under load); MCP ~14 req/s (8 parallel same-key ADDs → qty 1); 50 tracking pollers 0 errors; 8 Genie chats 2.7–5.5s first text; 5 parallel phone browsers 3.5–4.0s load. Known free-tier bottleneck: Render 0.1 CPU + single `kv` state row (migration to normalized Postgres tables is the next scaling step).

## Official assignment contract alignment & M6 evals (27 December)

- Added `POST /api/eval/token` (fresh isolated user with `diet`, `allergens`, `city`, `budget`), `GET/PATCH /api/profile`, and code-level allergen + diet (`veg`/`jain`/`eggetarian`) enforcement in `services/guardrails.py` inside `cart_service.add_item`.
- Added `preview_order` (5-min server-side `confirmation_id` bound to user + cart fingerprint + high-value flag), made MCP `place_order` strictly require `confirmation_id` (+ `confirm_high_value=true` above ₹2,000), added `cancel_order`, renamed `CONFIRMED` → `ACCEPTED`, and computed ETA from `prep_minutes` + Haversine distance.
- Added `backend/scripts/run_evals.py` covering all 40 intents in `intents.json`: improved from `34/40 (85.0%)` to `40/40 (100.0%)` with 0 violations after fixing upfront allergen warnings. 73 backend tests + frontend build green.

## Backend restructure (27 December) · local, not pushed

One Python project: `api/` split into accounts, catalog, cart and orders; `mcp_server/`; `agent/` split into app, turn, gemini, fallback and tools; `tests/` mirrors them. The three per-service dependency files and environments were replaced by one `pyproject.toml`; `requirements.txt` (Docker) is unchanged. A replay of 104 REST, MCP and agent requests, including both OpenAPI specs and the ten tool schemas, produced identical responses before and after. All 65 tests passed with only patch targets changed.

## Step-by-step connect page · live (26 December)

`/connect` is now three steps. Cursor (`cursor://anysphere.cursor-deeplink/mcp/install`) and VS Code (`vscode:mcp/install`) use their documented install links; Claude Code and Codex copy a command. The 24-hour key is shown only partly on screen and copied in full. Checked at 390px with a simulated sign-in; the links decode to the live address and Bearer header. Clicking them into Cursor or VS Code is not yet tested. Claude and ChatGPT web need OAuth (Slice D).
