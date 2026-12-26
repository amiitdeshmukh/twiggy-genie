"""One cart per user, one restaurant per cart; totals are always computed here."""
from decimal import Decimal
from time import time

from fastapi import APIRouter, Body, Depends, HTTPException

from . import catalog, store
from .accounts import current_user

COUPONS = {"TWIGGY50", "FREEDEL", "FIRSTORDER"}

router = APIRouter()


def cart_view(cart):
    coupon = cart.get("coupon")
    restaurant_id = None
    items = []
    subtotal = 0
    for dish_id, qty in cart.get("items", {}).items():
        dish = catalog.DISH_BY_ID[dish_id]
        restaurant_id = dish["restaurant_id"]
        price = round(Decimal(str(dish["price"])) * 100)
        subtotal += price * qty
        items.append({
            "id": dish_id, "dish_id": dish_id, "name": dish["name"], "price": price / 100,
            "qty": qty, "line_total": price * qty / 100, "veg_type": dish["veg_type"],
        })
    discount = 0
    if coupon == "TWIGGY50":
        discount = min((subtotal + 1) // 2, 10000)
    elif coupon == "FIRSTORDER":
        if subtotal > 29900:
            discount = 7500
        else:
            coupon = None
    delivery_fee = 4000 if items and subtotal < 49900 and coupon != "FREEDEL" else 0
    taxable = subtotal - discount
    gst = (taxable + 10) // 20
    return {
        "restaurant_id": restaurant_id,
        "restaurant_name": catalog.RESTAURANTS[restaurant_id]["name"] if restaurant_id else None,
        "items": items, "coupon": coupon,
        "totals": {
            "subtotal": subtotal / 100, "discount": discount / 100,
            "delivery_fee": delivery_fee / 100, "gst": gst / 100,
            "total": (taxable + delivery_fee + gst) / 100,
        },
    }


def save_cart(user_id, items, coupon, *changes):
    cart = {"items": items, "coupon": coupon} if items else {}
    view = cart_view(cart)
    if cart:
        cart["coupon"] = view["coupon"]
    store.save("carts", user_id, cart or None, *changes)
    return view


@router.get("/cart")
def get_cart(user_id: str = Depends(current_user)):
    return cart_view(store.STATE["carts"].get(user_id, {}))


@router.post("/cart/items")
def add_cart_item(
    dish_id: str = Body(), qty: int = Body(1, ge=1, strict=True),
    idempotency_key: str | None = Body(None, pattern=r"^[A-Za-z0-9_-]{1,64}$"),
    user_id: str = Depends(current_user),
):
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

        dish = catalog.DISH_BY_ID.get(dish_id)
        if dish is None:
            raise HTTPException(404, {"code": "not_found", "message": "Dish not found"})
        items = cart.get("items", {}).copy()
        if items and catalog.DISH_BY_ID[next(iter(items))]["restaurant_id"] != dish["restaurant_id"]:
            raise HTTPException(409, {"code": "different_restaurant", "message": "Clear the cart before adding from another restaurant"})
        items[dish_id] = items.get(dish_id, 0) + qty
        return save_cart(user_id, items, cart.get("coupon"), *changes)


@router.patch("/cart/items/{item_id}")
def update_cart_item(item_id: str, qty: int = Body(embed=True, ge=0, strict=True), user_id: str = Depends(current_user)):
    with store.LOCK:
        cart = store.STATE["carts"].get(user_id, {})
        items = cart.get("items", {}).copy()
        if item_id not in items:
            raise HTTPException(404, {"code": "not_found", "message": "Cart item not found"})
        if qty:
            items[item_id] = qty
        else:
            del items[item_id]
        return save_cart(user_id, items, cart.get("coupon"))


@router.delete("/cart/items/{item_id}")
def remove_cart_item(item_id: str, user_id: str = Depends(current_user)):
    return update_cart_item(item_id, 0, user_id)


@router.delete("/cart")
def clear_cart(user_id: str = Depends(current_user)):
    with store.LOCK:
        return save_cart(user_id, {}, None)


@router.post("/cart/coupon")
def apply_coupon(code: str = Body(embed=True), user_id: str = Depends(current_user)):
    code = code.strip().upper()
    if code not in COUPONS:
        raise HTTPException(422, {"code": "invalid_coupon", "message": "Unknown coupon code"})
    with store.LOCK:
        if code in store.STATE["used_coupons"].get(user_id, []):
            raise HTTPException(409, {"code": "coupon_already_used", "message": "Coupon already used"})
        items = store.STATE["carts"].get(user_id, {}).get("items", {})
        if code == "FIRSTORDER" and cart_view({"items": items})["totals"]["subtotal"] <= 299:
            raise HTTPException(422, {"code": "invalid_coupon", "message": "FIRSTORDER requires a subtotal above ₹299"})
        if not items:
            raise HTTPException(422, {"code": "empty_cart", "message": "Add an item before applying a coupon"})
        return save_cart(user_id, items, code)
