"""Order checkout, history and elapsed-time delivery tracking."""
import secrets
from time import time

from db.data import USERS
from core.config import ORDER_STAGES
from core.errors import BusinessRuleError, NotFoundError
from db import store
from services import catalog_service
from services.cart_service import cart_view


def place_order(user_id: str, address_id: str) -> dict:
    address = next((a for a in USERS[user_id]["addresses"] if a["id"] == address_id), None)
    if address is None:
        raise NotFoundError("Address not found")
    with store.LOCK:
        cart = cart_view(store.STATE["carts"].get(user_id, {}))
        if not cart["items"]:
            raise BusinessRuleError("empty_cart", "Add an item before placing an order")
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
            "address": address.copy(),
            "status": "PLACED",
            "placed_at": time(),
            "eta_mins": restaurant["delivery_mins"],
        }
        changes = [("carts", user_id, None)]
        if cart["coupon"]:
            used = store.STATE["used_coupons"].get(user_id, [])
            changes.append(("used_coupons", user_id, [*used, cart["coupon"]]))
        store.save("orders", order_id, order, *changes)
        return order


def list_orders(user_id: str) -> dict:
    orders = [order for order in store.STATE["orders"].values() if order["user_id"] == user_id]
    return {"orders": sorted(orders, key=lambda order: order["placed_at"], reverse=True)}


def get_order(user_id: str, order_id: str) -> dict:
    order = store.STATE["orders"].get(order_id)
    if order is None or order["user_id"] != user_id:
        raise NotFoundError("Order not found")
    return order


def track_order(user_id: str, order_id: str) -> dict:
    order = get_order(user_id, order_id)
    placed_at = order["placed_at"]
    elapsed = max(0, time() - placed_at)
    timeline = [
        {"status": status, "at": placed_at + offset}
        for status, offset in ORDER_STAGES
        if elapsed >= offset
    ]
    status = timeline[-1]["status"]
    return {
        "order_id": order_id,
        "status": status,
        "placed_at": placed_at,
        "timeline": timeline,
        "eta_mins": 0 if status == "DELIVERED" else max(0, order["eta_mins"] - int(elapsed // 60)),
    }
