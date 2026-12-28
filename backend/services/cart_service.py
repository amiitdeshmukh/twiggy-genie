"""Cart mutations, idempotent adds and coupon application."""
from time import time

from core.config import COUPON_RULES
from core.errors import BusinessRuleError, ConflictError, NotFoundError
from db import store
from services import auth_service, catalog_service, guardrails
from services.pricing import build_cart_view


def cart_view(cart: dict) -> dict:
    """Build a priced cart response view from raw stored cart data."""
    return build_cart_view(cart, catalog_service.DISH_BY_ID, catalog_service.RESTAURANTS)


def _save_cart(user_id: str, items: dict, coupon: str | None, *changes) -> dict:
    """Persist updated cart items and coupon alongside any extra state changes."""
    cart = {"items": items, "coupon": coupon} if items else {}
    view = cart_view(cart)
    if cart:
        cart["coupon"] = view["coupon"]
    store.save("carts", user_id, cart or None, *changes)
    return view


def get_cart(user_id: str) -> dict:
    """Read and price a user's current cart."""
    return cart_view(store.STATE["carts"].get(user_id, {}))


def add_item(user_id: str, dish_id: str, qty: int = 1, idempotency_key: str | None = None) -> dict:
    """Add dish quantity to cart with idempotency dedupe, safety guardrails and single-restaurant enforcement."""
    with store.LOCK:
        cart = store.STATE["carts"].get(user_id, {})
        changes = []
        if idempotency_key:
            now = time()
            keys = store.STATE.get("add_keys", {}).get(user_id, {})
            if keys.get(idempotency_key, 0) > now:
                return cart_view(cart)
            active = {key: expiry for key, expiry in keys.items() if expiry > now}
            active[idempotency_key] = now + store.ADD_KEY_TTL
            changes.append(("add_keys", user_id, active))

        dish = catalog_service.DISH_BY_ID.get(dish_id)
        if dish is None:
            raise NotFoundError("Dish not found")
        # Code-level guardrail: never add a dish that violates the user's allergens or diet.
        guardrails.enforce_dish_safety(auth_service.get_profile(user_id), dish)
        items = cart.get("items", {}).copy()
        if items and catalog_service.DISH_BY_ID[next(iter(items))]["restaurant_id"] != dish["restaurant_id"]:
            raise ConflictError("different_restaurant", "Clear the cart before adding from another restaurant")
        new_qty = items.get(dish_id, 0) + qty
        if new_qty > 50:
            raise BusinessRuleError("invalid_quantity", "Maximum 50 units per dish in a single order")
        items[dish_id] = new_qty
        return _save_cart(user_id, items, cart.get("coupon"), *changes)


def update_item(user_id: str, item_id: str, qty: int) -> dict:
    """Update or remove an existing dish line in a user's cart."""
    with store.LOCK:
        cart = store.STATE["carts"].get(user_id, {})
        items = cart.get("items", {}).copy()
        if item_id not in items:
            raise NotFoundError("Cart item not found")
        if qty:
            items[item_id] = qty
        else:
            del items[item_id]
        return _save_cart(user_id, items, cart.get("coupon"))


def clear_cart(user_id: str) -> dict:
    """Remove all items and any active coupon from a user's cart."""
    with store.LOCK:
        return _save_cart(user_id, {}, None)


def apply_coupon(user_id: str, raw_code: str) -> dict:
    """Validate coupon existence, one-time usage and subtotal eligibility before applying."""
    code = raw_code.strip().upper()
    rule = COUPON_RULES.get(code)
    if rule is None:
        raise BusinessRuleError("invalid_coupon", "Unknown coupon code")
    with store.LOCK:
        if code in store.STATE["used_coupons"].get(user_id, []):
            raise ConflictError("coupon_already_used", "Coupon already used")
        items = store.STATE["carts"].get(user_id, {}).get("items", {})
        subtotal_paise = round(cart_view({"items": items})["totals"]["subtotal"] * 100)
        if rule.min_subtotal_paise and subtotal_paise <= rule.min_subtotal_paise:
            raise BusinessRuleError("invalid_coupon", rule.min_subtotal_message)
        if not items:
            raise BusinessRuleError("empty_cart", "Add an item before applying a coupon")
        return _save_cart(user_id, items, code)
