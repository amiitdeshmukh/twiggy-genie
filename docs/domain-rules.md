# Commerce domain rules

Known requirements and planned invariants below; exact public shapes belong to contracts. Pending rules must be resolved from official brief before implementation.

## Dataset and selection

Preserve R001–R120 and D0001–D3000. A dish belongs to exactly its original restaurant. Original data includes six cities, restaurant cuisine/rating/open status/coordinates, dish veg_type (veg/egg/nonveg), Jain flag, spice level, allergens, price in rupees, preparation minutes and rating. Resolve location-based searching and vegetarian restaurant semantics from official requirements. Checkout rejects closed restaurants. Revalidating when adding a dish is planned.

## Cart and pricing

One active cart per user and one restaurant per cart. A different-restaurant add preserves the existing cart. Quantity and zero behavior follow the [REST contract](contracts/rest-api.md#implemented-cart-and-coupons). The server calculates in integer paise and returns rupees at cent precision. Delivery is ₹40 and becomes free at a subtotal of ₹499 or with FREEDEL. GST is 5% of subtotal minus discount. Total is subtotal minus discount plus delivery and GST. Percentage calculations round half up to the nearest paise.

## Coupons

| Code | Recorded rule |
|---|---|
| TWIGGY50 | 50% off up to Rs100 |
| FREEDEL | Free delivery |
| FIRSTORDER | Rs75 off when the subtotal exceeds Rs299 |

One active coupon per cart. Reapplying the active, unredeemed code is allowed. Applying a coupon to an empty cart fails. Removing the final line clears the coupon, and a subtotal of ₹299 or less removes FIRSTORDER. Checkout records the coupon in the user's `used_coupons`. Subsequent application of that code returns 409. Any additional first-order restriction remains pending.

## Addresses, ordering and tracking

Only authenticated user's address/cart/order can be used. Seed users and addresses with coordinates across required cities after format decisions. Require meaningful confirmation before ordering; clarify missing address or dietary constraints. Supplied intents include additional confirmation for above Rs2000 orders and allergy-based refusal/alternatives. Resolve how confirmation applies to external clients without inventing schemas.

Checkout validates the owned address, a nonempty cart and an open restaurant. It snapshots current cart items, server totals and address. One locked state write creates the order, redeems the coupon and clears the cart. A failed write preserves cart and redemption state. Concurrent checkouts of the same cart serialize in the single API worker. A repeat after success sees an empty cart unless the user refills it. A request idempotency key remains pending contract verification.

The order snapshots `PLACED` and the restaurant's `delivery_mins`. Tracking derives the current status from elapsed seconds since `placed_at`. Stages begin at PLACED (0), CONFIRMED (30), PREPARING (90), OUT_FOR_DELIVERY (240) and DELIVERED (480). Each reached stage appears at its scheduled epoch time. Tracking subtracts whole elapsed minutes from the original ETA, clamps at zero and returns zero on delivery.

## Dietary constraints

Honor explicit diet (including Jain), allergens and budget from user profile/conversation. Use structured dataset fields; do not infer missing allergen safety. Offer appropriate alternatives or refuse incompatible selections, clarify ambiguity, preserve relevant constraints across turns. Agent policy plus backend authorization/validation defend against malicious descriptions. See [security](security.md) and [edge cases](edge-cases.md).
