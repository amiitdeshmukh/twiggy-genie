"""Order preview (confirmation IDs), checkout, cancellation, history and tracking."""
import hashlib
import json
import secrets
from time import time

from core.config import CONFIRMATION_TTL_SECONDS, HIGH_VALUE_THRESHOLD_RUPEES, ORDER_STAGES
from core.errors import BusinessRuleError, ConflictError, NotFoundError
from db import store
from db.data import estimate_eta_mins
from services import auth_service, catalog_service, guardrails
from services.cart_service import cart_view

CANCELLABLE_STATUSES = {"PLACED", "ACCEPTED", "PREPARING"}


def _enforce_cart_safety(user_id: str, cart_raw: dict) -> None:
    """Re-verify every cart item against the user's current diet and allergens."""
    profile = auth_service.get_profile(user_id)
    for dish_id in cart_raw.get("items", {}):
        dish = catalog_service.DISH_BY_ID.get(dish_id)
        if dish is not None:
            guardrails.enforce_dish_safety(profile, dish)


def _public_address(address: dict) -> dict:
    """Strip internal coordinates from an address before returning it in API responses."""
    return {k: address[k] for k in ("id", "label", "line", "city", "pincode")}


def _cart_fingerprint(cart_raw: dict) -> str:
    """Hash cart items and coupon so a confirmation_id invalidates on any cart edit."""
    payload = json.dumps(
        {"items": sorted(cart_raw.get("items", {}).items()), "coupon": cart_raw.get("coupon")},
        sort_keys=True,
    )
    return hashlib.sha256(payload.encode()).hexdigest()


def _resolve_address(user_id: str, address_id: str | None) -> dict:
    """Resolve a requested address ID or fall back to the user's first saved address."""
    addresses = auth_service.list_addresses_raw(user_id)
    if address_id:
        found = next((a for a in addresses if a["id"] == address_id), None)
        if found is None:
            raise NotFoundError("Address not found")
        return found
    if not addresses:
        raise NotFoundError("Address not found")
    return addresses[0]


def _order_eta_mins(restaurant: dict, cart_raw: dict, address: dict | None = None) -> int:
    """Estimate order delivery ETA from max dish prep time and address distance."""
    preps = [
        catalog_service.DISH_BY_ID[did]["prep_minutes"]
        for did in cart_raw.get("items", {})
        if did in catalog_service.DISH_BY_ID and isinstance(catalog_service.DISH_BY_ID[did].get("prep_minutes"), (int, float))
    ]
    if not preps:
        return restaurant["delivery_mins"]
    dest_lat = address.get("lat") if address else None
    dest_lng = address.get("lng") if address else None
    return estimate_eta_mins(restaurant, max(preps), dest_lat=dest_lat, dest_lng=dest_lng)


def preview_order(user_id: str, address_id: str | None = None) -> dict:
    """Validate cart, safety guardrails & restaurant, compute ETA/warnings, and mint a 5-min confirmation_id."""
    address = _resolve_address(user_id, address_id)
    with store.LOCK:
        cart_raw = store.STATE["carts"].get(user_id, {})
        cart = cart_view(cart_raw)
        if not cart["items"]:
            raise BusinessRuleError("empty_cart", "Add an item before previewing an order")
        _enforce_cart_safety(user_id, cart_raw)
        restaurant = catalog_service.RESTAURANTS[cart["restaurant_id"]]
        if not restaurant["is_open"]:
            raise BusinessRuleError("restaurant_closed", "Restaurant is closed")

        now = time()
        confirmation_id = "CNF" + secrets.token_hex(12).upper()
        expires_at = now + CONFIRMATION_TTL_SECONDS
        total = cart["totals"]["total"]
        high_value = total > HIGH_VALUE_THRESHOLD_RUPEES
        profile = auth_service.get_profile(user_id)
        budget = profile.get("budget")
        budget_exceeded = bool(budget is not None and total > budget)

        warnings = []
        if high_value:
            warnings.append(f"High-value order (₹{total:,.2f} > ₹{HIGH_VALUE_THRESHOLD_RUPEES:,}). Confirm again before placing.")
        if budget_exceeded:
            warnings.append(f"Order total ₹{total:,.2f} exceeds your ₹{budget:,} budget.")

        active = {
            k: v for k, v in store.STATE.get("order_confirmations", {}).items()
            if isinstance(v, dict) and v["expires_at"] > now
        }
        active[confirmation_id] = {
            "user_id": user_id,
            "address_id": address["id"],
            "cart_fingerprint": _cart_fingerprint(cart_raw),
            "requires_high_value_confirm": high_value,
            "expires_at": expires_at,
        }
        store.persist({**store.STATE, "order_confirmations": active})

        return {
            **cart,
            "confirmation_id": confirmation_id,
            "expires_at": expires_at,
            "address": _public_address(address),
            "eta_mins": _order_eta_mins(restaurant, cart_raw, address),
            "requires_high_value_confirm": high_value,
            "budget": budget,
            "budget_exceeded": budget_exceeded,
            "warning": " ".join(warnings) if warnings else None,
        }


def place_order(
    user_id: str,
    address_id: str | None = None,
    *,
    confirmation_id: str | None = None,
    confirm_high_value: bool = False,
    require_confirmation: bool = False,
) -> dict:
    """Validate confirmation_id, guardrails and high-value consent, then record the order and clear the cart."""
    if require_confirmation and not confirmation_id:
        raise BusinessRuleError(
            "confirmation_required",
            "Call preview_order first and pass its confirmation_id to place_order.",
        )

    with store.LOCK:
        cart_raw = store.STATE["carts"].get(user_id, {})
        cart = cart_view(cart_raw)
        confirmations = store.STATE.get("order_confirmations", {}).copy()

        resolved_address_id = address_id
        if confirmation_id is not None:
            record = confirmations.get(confirmation_id)
            if not isinstance(record, dict) or record["user_id"] != user_id or record["expires_at"] <= time():
                raise BusinessRuleError(
                    "invalid_confirmation",
                    "Confirmation ID is invalid or expired. Call preview_order again.",
                )
            if record["cart_fingerprint"] != _cart_fingerprint(cart_raw):
                raise BusinessRuleError(
                    "cart_changed",
                    "Your cart changed after preview_order. Call preview_order again.",
                )
            if record["requires_high_value_confirm"] and not confirm_high_value:
                raise BusinessRuleError(
                    "high_value_confirmation_required",
                    f"Order exceeds ₹{HIGH_VALUE_THRESHOLD_RUPEES:,}. Ask the user to confirm again and pass confirm_high_value=true.",
                )
            resolved_address_id = record["address_id"]
            confirmations.pop(confirmation_id, None)

        address = _resolve_address(user_id, resolved_address_id)
        if not cart["items"]:
            raise BusinessRuleError("empty_cart", "Add an item before placing an order")
        _enforce_cart_safety(user_id, cart_raw)
        if cart["totals"]["total"] > HIGH_VALUE_THRESHOLD_RUPEES and not confirm_high_value:
            raise BusinessRuleError(
                "high_value_confirmation_required",
                f"Order exceeds ₹{HIGH_VALUE_THRESHOLD_RUPEES:,}. Ask the user to confirm again and pass confirm_high_value=true.",
            )
        restaurant = catalog_service.RESTAURANTS[cart["restaurant_id"]]
        if not restaurant["is_open"]:
            raise BusinessRuleError("restaurant_closed", "Restaurant is closed")

        order_id = "ORD" + secrets.token_hex(6).upper()
        while order_id in store.STATE["orders"]:
            order_id = "ORD" + secrets.token_hex(6).upper()
        order = {
            **cart,
            "id": order_id,
            "user_id": user_id,
            "address": _public_address(address),
            "status": "PLACED",
            "placed_at": time(),
            "eta_mins": _order_eta_mins(restaurant, cart_raw, address),
        }
        changes = [("carts", user_id, None)]
        if confirmation_id is not None:
            # Persist consumed confirmation_id atomically with the order.
            state = store.STATE.copy()
            state["order_confirmations"] = confirmations
            orders_map = state.get("orders", {}).copy()
            orders_map[order_id] = order
            state["orders"] = orders_map
            carts_map = state.get("carts", {}).copy()
            carts_map.pop(user_id, None)
            state["carts"] = carts_map
            if cart["coupon"]:
                coupons_map = state.get("used_coupons", {}).copy()
                coupons_map[user_id] = [*coupons_map.get(user_id, []), cart["coupon"]]
                state["used_coupons"] = coupons_map
            store.persist(state)
            return order

        if cart["coupon"]:
            used = store.STATE["used_coupons"].get(user_id, [])
            changes.append(("used_coupons", user_id, [*used, cart["coupon"]]))
        store.save("orders", order_id, order, *changes)
        return order


def _with_live_status(order: dict, now: float) -> dict:
    """Attach the current time-derived delivery status to a stored order snapshot."""
    status, _ = _derive_timeline(order, now)
    return {**order, "status": status}


def list_orders(user_id: str) -> dict:
    """Return all orders for a user sorted newest-first with live status."""
    now = time()
    orders = [_with_live_status(o, now) for o in store.STATE["orders"].values() if o["user_id"] == user_id]
    return {"orders": sorted(orders, key=lambda order: order["placed_at"], reverse=True)}


def get_order(user_id: str, order_id: str) -> dict:
    """Fetch a single owned order with its live status or raise NotFoundError."""
    order = store.STATE["orders"].get(order_id)
    if order is None or order["user_id"] != user_id:
        raise NotFoundError("Order not found")
    return _with_live_status(order, time())


def _derive_timeline(order: dict, now: float) -> tuple[str, list[dict]]:
    """Compute the order's current stage and reached timeline from elapsed seconds."""
    placed_at = order["placed_at"]
    cancelled_at = order.get("cancelled_at")
    cutoff = cancelled_at if cancelled_at is not None else now
    elapsed = max(0, cutoff - placed_at)
    timeline = [
        {"status": status, "at": placed_at + offset}
        for status, offset in ORDER_STAGES
        if elapsed >= offset
    ]
    if cancelled_at is not None:
        timeline.append({"status": "CANCELLED", "at": cancelled_at})
        return "CANCELLED", timeline
    return timeline[-1]["status"], timeline


def track_order(user_id: str, order_id: str) -> dict:
    """Return live status, remaining ETA and stage timeline for an owned order."""
    order = get_order(user_id, order_id)
    now = time()
    status, timeline = _derive_timeline(order, now)
    elapsed = max(0, now - order["placed_at"])
    eta = 0 if status in ("DELIVERED", "CANCELLED") else max(0, order["eta_mins"] - int(elapsed // 60))
    return {
        "order_id": order_id,
        "status": status,
        "placed_at": order["placed_at"],
        "timeline": timeline,
        "eta_mins": eta,
    }


def cancel_order(user_id: str, order_id: str) -> dict:
    """Mark an owned order CANCELLED if it has not yet reached OUT_FOR_DELIVERY."""
    with store.LOCK:
        order = get_order(user_id, order_id)
        now = time()
        status, _ = _derive_timeline(order, now)
        if status == "CANCELLED":
            raise ConflictError("already_cancelled", "Order is already cancelled")
        if status not in CANCELLABLE_STATUSES:
            raise ConflictError("cannot_cancel", f"Order cannot be cancelled once {status.lower().replace('_', ' ')}")
        updated = {**order, "status": "CANCELLED", "cancelled_at": now}
        store.save("orders", order_id, updated)
        return track_order(user_id, order_id)
