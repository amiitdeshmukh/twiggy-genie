"""Checkout, order history and the elapsed-time delivery simulator."""
import secrets
from time import time

from fastapi import APIRouter, Body, Depends, HTTPException

from . import catalog, store
from .accounts import current_user
from .cart import cart_view
from .data import USERS

ORDER_STAGES = (
    ("PLACED", 0), ("CONFIRMED", 30), ("PREPARING", 90),
    ("OUT_FOR_DELIVERY", 240), ("DELIVERED", 480),
)

router = APIRouter()


@router.post("/orders", status_code=201)
def place_order(address_id: str = Body(embed=True), user_id: str = Depends(current_user)):
    address = next((address for address in USERS[user_id]["addresses"] if address["id"] == address_id), None)
    if address is None:
        raise HTTPException(404, {"code": "not_found", "message": "Address not found"})
    with store.LOCK:
        cart = cart_view(store.STATE["carts"].get(user_id, {}))
        if not cart["items"]:
            raise HTTPException(422, {"code": "empty_cart", "message": "Add an item before placing an order"})
        restaurant = catalog.RESTAURANTS[cart["restaurant_id"]]
        if not restaurant["is_open"]:
            raise HTTPException(422, {"code": "restaurant_closed", "message": "Restaurant is closed"})
        order_id = "ORD" + secrets.token_hex(6).upper()
        while order_id in store.STATE["orders"]:
            order_id = "ORD" + secrets.token_hex(6).upper()
        order = {
            **cart, "id": order_id, "user_id": user_id, "address": address.copy(),
            "status": "PLACED", "placed_at": time(), "eta_mins": restaurant["delivery_mins"],
        }
        changes = [("carts", user_id, None)]
        if cart["coupon"]:
            used = store.STATE["used_coupons"].get(user_id, [])
            changes.append(("used_coupons", user_id, [*used, cart["coupon"]]))
        store.save("orders", order_id, order, *changes)
        return order


@router.get("/orders")
def list_orders(user_id: str = Depends(current_user)):
    orders = [order for order in store.STATE["orders"].values() if order["user_id"] == user_id]
    return {"orders": sorted(orders, key=lambda order: order["placed_at"], reverse=True)}


@router.get("/orders/{id}")
def order_details(id: str, user_id: str = Depends(current_user)):
    order = store.STATE["orders"].get(id)
    if order is None or order["user_id"] != user_id:
        raise HTTPException(404, {"code": "not_found", "message": "Order not found"})
    return order


@router.get("/orders/{id}/track")
def track_order(id: str, user_id: str = Depends(current_user)):
    order = order_details(id, user_id)
    placed_at = order["placed_at"]
    elapsed = max(0, time() - placed_at)
    timeline = [{"status": status, "at": placed_at + offset} for status, offset in ORDER_STAGES if elapsed >= offset]
    status = timeline[-1]["status"]
    return {
        "order_id": id, "status": status, "placed_at": placed_at, "timeline": timeline,
        "eta_mins": 0 if status == "DELIVERED" else max(0, order["eta_mins"] - int(elapsed // 60)),
    }
