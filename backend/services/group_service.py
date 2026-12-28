"""Shareable group orders: friends add items from a link, host merges into cart."""
import secrets
from time import time

from core.errors import BusinessRuleError, NotFoundError, UnauthorizedError
from db import store
from services import auth_service, cart_service, catalog_service


def create_group(host_user_id: str, restaurant_id: str) -> dict:
    """Open a new shareable group order for an open restaurant."""
    restaurant = catalog_service.get_restaurant(restaurant_id)
    if not restaurant["is_open"]:
        raise BusinessRuleError("restaurant_closed", "Restaurant is closed")
    host = auth_service.get_user(host_user_id)
    code = "GRP" + secrets.token_hex(3).upper()
    record = {
        "code": code,
        "host_user_id": host_user_id,
        "host_name": host["name"] if host else "Host",
        "restaurant_id": restaurant_id,
        "restaurant_name": restaurant["name"],
        "items": [],
        "created_at": time(),
        "merged": False,
    }
    with store.LOCK:
        store.save("group_orders", code, record)
    return get_group(code)


def get_group(code: str) -> dict:
    """Return group order details, running total and the restaurant's menu."""
    record = store.STATE.get("group_orders", {}).get(code.upper())
    if not record:
        raise NotFoundError("Group order not found")
    menu = catalog_service.get_menu(record["restaurant_id"], limit=30)["dishes"]
    total = round(sum(item["price"] * item["qty"] for item in record["items"]), 2)
    return {**record, "total": total, "menu": menu}


def add_guest_item(code: str, guest: str, dish_id: str, qty: int = 1) -> dict:
    """Append or increment a guest's dish pick on an open group order."""
    guest_name = guest.strip()[:40]
    if not guest_name:
        raise BusinessRuleError("invalid_guest", "Enter your name first")
    if qty < 1 or qty > 20:
        raise BusinessRuleError("invalid_quantity", "Quantity must be between 1 and 20")
    key = code.upper()
    with store.LOCK:
        record = store.STATE.get("group_orders", {}).get(key)
        if not record:
            raise NotFoundError("Group order not found")
        if record.get("merged"):
            raise BusinessRuleError("group_closed", "This group order was already merged into the host's cart")
        dish = catalog_service.DISH_BY_ID.get(dish_id)
        if not dish or dish["restaurant_id"] != record["restaurant_id"]:
            raise NotFoundError("Dish not found on this restaurant's menu")
        items = [dict(i) for i in record["items"]]
        existing = next((i for i in items if i["guest"].casefold() == guest_name.casefold() and i["dish_id"] == dish_id), None)
        if existing:
            existing["qty"] = min(20, existing["qty"] + qty)
        else:
            items.append({
                "guest": guest_name,
                "dish_id": dish_id,
                "name": dish["name"],
                "price": float(dish["price"]),
                "qty": qty,
                "veg_type": dish["veg_type"],
            })
        store.save("group_orders", key, {**record, "items": items})
    return get_group(key)


def merge_into_host_cart(code: str, user_id: str) -> dict:
    """Transfer all group picks into the host's cart through cart_service and lock the group."""
    key = code.upper()
    record = store.STATE.get("group_orders", {}).get(key)
    if not record:
        raise NotFoundError("Group order not found")
    if record["host_user_id"] != user_id:
        raise UnauthorizedError("Only the group host can merge items into the cart")
    if not record["items"]:
        raise BusinessRuleError("empty_group", "No items added to this group order yet")

    cart_service.clear_cart(user_id)
    last_view = None
    for item in record["items"]:
        last_view = cart_service.add_item(user_id, item["dish_id"], item["qty"])
    with store.LOCK:
        store.save("group_orders", key, {**record, "merged": True})
    return last_view or cart_service.get_cart(user_id)
