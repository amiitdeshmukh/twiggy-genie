# Commerce domain rules

Known requirements and planned invariants below; exact public shapes belong to contracts. Pending rules must be resolved from official brief before implementation.

## Dataset and selection

Preserve R001–R120 and D0001–D3000. A dish belongs to exactly its original restaurant. Original data includes six cities, restaurant cuisine/rating/open status/coordinates, dish veg_type (veg/egg/nonveg), Jain flag, spice level, allergens, price in rupees, preparation minutes and rating. Resolve location-based searching and vegetarian restaurant semantics from official requirements. Closed restaurants must reject orders; planned revalidation on add and checkout.

## Cart and pricing

One active cart per user, one restaurant per cart. Reject a different-restaurant add and preserve cart, offer removal/start-again through supported tools. Quantity bounds and zero behavior pending. Server computes totals after every mutation; store integer paise and convert dataset rupees accurately. Exact subtotal, tax, delivery, discount, threshold and rounding rules pending official verification. Frontend displays authoritative totals.

## Coupons

| Code | Recorded rule |
|---|---|
| TWIGGY50 | 50% off up to Rs100 |
| FREEDEL | Free delivery |
| FIRSTORDER | Rs75 off over Rs299; first-order eligibility |

Each once per user, enforced server-side with unique user/coupon redemption. Record redemption on successful order, not tentative application. FIRSTORDER based on successfully placed orders; verify exact eligibility, threshold inclusivity, calculation base and stacking before coding. Reject reuse.

## Addresses, ordering and tracking

Only authenticated user's address/cart/order can be used. Seed users and addresses with coordinates across required cities after format decisions. Require meaningful confirmation before ordering; clarify missing address or dietary constraints. Supplied intents include additional confirmation for above Rs2000 orders and allergy-based refusal/alternatives. Resolve how confirmation applies to external clients without inventing schemas.

Place order in one transaction: validate restaurant, items, address, coupon and totals, snapshot items/prices/address/fees, create order, redeem coupon, clear cart. Preserve cart/redemption state on failure. Use unique order request identifier if contract permits plus transaction/cart checks; retries must not duplicate order. Handle concurrent updates consistently.

ETA = prep_minutes + travel from restaurant coordinates to user address. Distance algorithm, speed, prep aggregation and rounding TBD. Tracking transitions PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED. Derive from elapsed UTC placed_at time, no worker initially; stage durations TBD.

## Dietary constraints

Honor explicit diet (including Jain), allergens and budget from user profile/conversation. Use structured dataset fields; do not infer missing allergen safety. Offer appropriate alternatives or refuse incompatible selections, clarify ambiguity, preserve relevant constraints across turns. Agent policy plus backend authorization/validation defend against malicious descriptions. See [security](security.md) and [edge cases](edge-cases.md).
