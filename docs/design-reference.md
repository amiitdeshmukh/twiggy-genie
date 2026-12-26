# Twiggy Genie design reference

## Amit's direction

"Need design like a 10years ex designer" · "extract designs of good apps like
eat cliv" (EatClub) · "I need compact and clean design. No ai slop casual
design!" · "tell it to extract Ui of best food apps… Check blinkit, Zomato,
swiggy, Eatclub all!"

## Rejection record (24 Dec 2026)

Amit tested the first compact redesign on his phone and rejected it:
**"Bull shit design!"** He was right. Diagnosis: giant rounded container card
floating on beige, eight big beige tiles with thin line icons, oversized hero
heading, coupon strip and chips clipped at the right edge, washed-out send
button, and zero food imagery. Root cause: patterns were extracted as text but
applied as beige minimalism, and "no fake food photos" was over-applied into
no photos at all. Real food apps are photo-led.

## Measured extraction (Blinkit, Zomato, Swiggy, EatClub)

Studied from public web UIs, public app screenshots, and publicly served CSS
tokens. Reference downloads were kept outside the repo and deleted after use.
Patterns are implemented in our own original code and identity — no copied
code, logos, photos, assets, or branding.

| App | Measured patterns |
| --- | --- |
| Blinkit | Okra type, most text 12–14px, section titles 18px/800. Dense grid, 12–16px gutters. Category tiles ~88x90, radius 12. ADD button 66x32, pale-green fill, 1px green border, radius 6, 13px semibold. Grays #666/#828282/#999, borders #e8e8e8, white canvas. Header = delivery ETA + location, then search, category tabs, shelves. Solid cart bar at bottom. |
| Swiggy | White canvas, ink #282c3f, muted #686b78, border #e9e9eb, one orange accent, green rating pill. Restaurant card: 16:10 photo, dark bottom scrim with bold white offer, name 17–18px/800, rating pill with star, 13px time/cuisine meta, dashed offer footer. "What's on your mind?" circular photo rail (~56–64px, 12px label). Filter chips ~32px, horizontal scroll. Dish: square photo radius ~12, ADD overlapping photo bottom-right, veg/non-veg square marks, bold price. |
| Zomato | Ink #1c1c1c, bg #f8f8f8, rating green #267e3e, type scale 12/13/14/16/18/20, radius 6–8 controls / ~12 images. Circular "inspiration" photo rail, top-brands rail, restaurant cards with offer badge on photo, name bold + green rating pill right, cuisine/cost/time meta row. Partially-hidden chips signal scroll. |
| EatClub | Mulish, type 12/14/16/20/24, ink #0c0d0d, radius 10–12. Curated brand photo cards with badge overlay, flat offer stated upfront in a bold strip, cart bar with total + savings, short navigation, mood entry points, value anchors (meals from ₹99). |

## Twiggy system (adopted)

- White canvas, ink #1c1917, muted #78716c, border #e7e5e4, our burnt-orange
  accent #c2410c, rating/veg green #15803d. DM Sans. 16px mobile gutters.
- Mobile-first full-bleed: compact header with delivery location, black offer
  strip (fully visible, wraps — never clipped), circular cuisine photo rail,
  craving chips with fade-edge scroll affordance, photo-led restaurant feed.
- Section titles 17px/700, restaurant name 16px/700, meta 12–13px, chips 32px,
  category circles 64px, restaurant image 16:10 radius 12, dish thumb 104px
  square with overlapping ADD. Hairline borders, minimal shadow.
- Composer sticky at bottom above the ink cart bar; solid orange send button.
- Reject: beige tile grids, line-icon category tiles, hero headings, floating
  container cards, gradients/blobs, emoji icons, playful copy, clipped strips.

## Photography

Food photos are Unsplash CDN images (`images.unsplash.com`), mapped by
cuisine/dish keyword in `frontend/genie/src/lib/food-images.ts`, each URL
verified to load. Unsplash License: free to use; attribution appreciated —
photos via Unsplash contributors. No EatClub/Swiggy/Zomato/Blinkit assets.

## V2 rejection + V3 direction (24 Dec 2026, evening)

Amit rejected the photo-led redo on his phone too: **"Still feels like slop!!!
Dont you review it!! I need out of the box compact and user friendly design!"**
He was right again: half the screen was an empty white void while the feed
loaded, a "Loading cart…" bar sat at the bottom, the black offer strip and
greeting + "What's on your mind?" circles were a generic Swiggy clone, and
nothing was agent-first. Screenshot review had missed loading/empty states.

V3 is agent-first, compact, and dense — a food counter with a concierge, not a
Swiggy clone. Mobile above-fold contract (390x844, screenshot-proven loaded
and loading): 48px header with location + avatar; sticky agent bar with
rotating example cravings; one slim dashed offer line; one craving-chip row;
"Popular near you" with filter chips and at least two compact restaurant rows
(76px photo, name, green rating pill, time/price/veg, offer line) visible
without scrolling; bottom nav (Home, Orders, Connect, Cart with badge); cart
bar only when the cart has items. Loading is skeleton rows plus a
waking-the-kitchen note — never a blank void, never "Loading cart…". Feed is
cached in sessionStorage and prefetched via MCP `search_restaurants`.
Ticket details (dashed separators, offer lines) are the identity; no
gradients, blobs, emoji, hero, beige tiles, or black banner.

## Thread formatting rules (24 Dec evening audit)

Genie replies render markdown compactly — literal `**`, `#`, or list markers
must never reach the screen, including mid-stream. A thread never dead-ends:
contextual suggestion chips sit under the latest reply. New turns scroll to
the question, not under tool results; the Browse bar is solid, never
overlapping content. Prices: whole rupees clean (₹286), paise two digits
(₹300.30). Errors are human sentences, never raw tool plumbing.

## V6 Genie-first (26 December, current)

Amit: "Genie is our USP and it's too hidden", text sizes must follow the
screen. Replaces V5 Home layout and supersedes the earlier "AI lives in the
Genie tab only" rule.

- Home opens with the Genie box (input plus three suggestions from the city's
  cuisines); typing or tapping there continues in the Genie chat.
- Genie is a filled amber button in the phone tab bar and desktop header.
- Then round cuisine photos, restaurant count, search and sort. Restaurants are
  compact rows on phones and photo cards in two or three columns from 640px.
- One fluid type scale in `globals.css` (`display`, `title`, `name`, `body`,
  `meta`). Home content is up to 1152px wide.
- Phone keyboard: text fields are at least 16px (stops iOS zooming), the app
  follows the visible area above the keyboard, and the tab bar hides while typing.
- Connect page: three steps (choose app, connect, try it) with one action per
  step. Cursor and VS Code use install links; Claude Code and Codex paste a
  command. Keys, addresses and tool names sit under a closed Advanced section.

## V5 direction (26 December)

Replaces the colours and photography above. Near-black `#100f0e`, text
`#f6f1e9`, one amber accent `#ffb52e`, DM Sans. Home opens with a large count of
open kitchens, then search, underlined cuisine tabs, one full-width photo for
the first result and 96px rows after it. Menus have one cover photo and
text-only dish rows: stock photos could not match dishes. Square-ish 6px
corners; no white surfaces.

Logo: a wisp rising from a bowl, ink `#1b1204` on amber. Master files are
`frontend/genie/src/app/icon.svg` and `components/genie-glyph.tsx` (also the
Genie tab icon). Tab bar: lucide outlines, soft fill and a top mark when active.

## V4 direction (26 December)

One goal: pick food and pay with the least reading. Replaces the V3 layout
above where they differ.

- Header: brand mark and the real delivery address; no placeholder location.
- Home: only the delivery city, then search, cuisine chips, count with sort.
  72px photo rows with name, rating/time/price and cuisine. No repeated offer
  line and no Ask Genie pill; AI lives in the Genie tab.
- Menu: sticky name, search and Veg only. Versions of a dish share one row
  ("from ₹272 · 4 options") and are picked in a bottom sheet.
- Cart and checkout: primary button stays at the bottom. Each coupon says what
  it does; codes that would be wasted are disabled with the reason.
- Orders: arrival time first, then the timeline. No order IDs on screen.
- Closed restaurants: grey photo, listed last, no ADD buttons. Say "Closed
  right now" once, with no instructions (Amit, 26 Dec).
- A dish from a second restaurant asks "Start a new cart?" instead of failing.
- Each screen scrolls on its own; Home and Genie keep their state.
