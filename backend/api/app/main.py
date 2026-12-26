import secrets
from decimal import Decimal
from functools import lru_cache
from hashlib import sha256
from time import time
from typing import Literal, Optional

from fastapi import Body, Depends, FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from langchain_core.rate_limiters import InMemoryRateLimiter

from . import store
from .data import DATASET, USERS, load_data

RESTAURANTS, DISHES = load_data(DATASET, store.DATABASE_URL)

app = FastAPI(title="Twiggy API", lifespan=store.lifespan)
DISH_BY_ID = {dish["id"]: dish for dish in DISHES}
COUPONS = {"TWIGGY50", "FREEDEL", "FIRSTORDER"}
ORDER_STAGES = (
    ("PLACED", 0), ("CONFIRMED", 30), ("PREPARING", 90),
    ("OUT_FOR_DELIVERY", 240), ("DELIVERED", 480),
)
SORT_FIELDS = {
    "rating": "rating", "delivery_time": "delivery_mins",
    "price_low": "price_band", "price_high": "price_band",
}


@app.exception_handler(HTTPException)
async def api_error(request: Request, error: HTTPException):
    return JSONResponse(status_code=error.status_code, content={"error": error.detail})


def current_user(request: Request):
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    key = sha256(token.strip().encode()).hexdigest()
    session = store.STATE["tokens"].get(key) if scheme.casefold() == "bearer" else None
    if not isinstance(session, dict) or session["expires_at"] <= time() or session["user_id"] not in USERS:
        raise HTTPException(401, {"code": "unauthorized", "message": "Valid Bearer token required"})
    return session["user_id"]


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/restaurants")
def list_restaurants(
    q: str = "",
    cuisine: str = "",
    veg: Optional[bool] = None,
    rating: float = Query(0, ge=0, le=5),
    max_delivery_mins: Optional[int] = Query(None, ge=0),
    sort: Literal["rating", "delivery_time", "price_low", "price_high"] = "rating",
    limit: int = Query(20, ge=1),
    offset: int = Query(0, ge=0),
):
    q, cuisine = q.strip().casefold(), cuisine.strip().casefold()
    matches = []
    for restaurant in RESTAURANTS.values():
        if q and not any(q in restaurant[field].casefold() for field in ("name", "cuisine", "city")):
            continue
        if cuisine and cuisine != restaurant["cuisine"].casefold():
            continue
        if veg is not None and restaurant["has_veg"] != veg:
            continue
        if restaurant["rating"] < rating:
            continue
        if max_delivery_mins is not None and restaurant["delivery_mins"] > max_delivery_mins:
            continue
        matches.append(restaurant)
    matches.sort(key=lambda restaurant: restaurant[SORT_FIELDS[sort]], reverse=sort in ("rating", "price_high"))
    return {"restaurants": matches[offset:offset + limit], "total": len(matches)}


@app.get("/restaurants/{id}")
def restaurant_details(id: str):
    restaurant = RESTAURANTS.get(id)
    if restaurant is None:
        raise HTTPException(404, {"code": "not_found", "message": "Restaurant not found"})
    return restaurant


@app.get("/restaurants/{id}/menu")
def restaurant_menu(
    id: str,
    q: str = "",
    category: str = "",
    veg: bool = False,
    limit: int = Query(20, ge=1),
    offset: int = Query(0, ge=0),
):
    restaurant_details(id)
    q, category = q.strip().casefold(), category.strip().casefold()
    matches = [
        dish for dish in DISHES
        if dish["restaurant_id"] == id and q in dish["name"].casefold()
        and (not category or category == dish["category"].casefold())
        and (not veg or dish["veg_type"] == "veg")
    ]
    return {"restaurant_id": id, "dishes": matches[offset:offset + limit], "total": len(matches)}


@lru_cache(maxsize=4096)
def login_limit(scope, key):
    burst = 30 if scope == "ip" else 12
    bucket = InMemoryRateLimiter(requests_per_second=burst / 60, max_bucket_size=burst)
    bucket.available_tokens = burst
    return bucket


def issue_session(user_id):
    token = secrets.token_hex(32)
    with store.LOCK:
        now = time()
        sessions = {
            key: session for key, session in store.STATE["tokens"].items()
            if isinstance(session, dict) and session["expires_at"] > now
        }
        owned = [key for key, session in sessions.items() if session["user_id"] == user_id]
        for key in owned[:-9]:
            del sessions[key]
        sessions[sha256(token.encode()).hexdigest()] = {"user_id": user_id, "expires_at": now + 86400}
        store.persist({**store.STATE, "tokens": sessions})
    return token


@app.post("/auth/login")
def login(request: Request, credentials: dict[str, str]):
    email = credentials.get("email", "").strip().casefold()
    account = email if any(user["email"] == email for user in USERS.values()) else "unknown"
    if (not login_limit("ip", request.client.host).acquire(blocking=False)
            or not login_limit("user", account).acquire(blocking=False)):
        raise HTTPException(429, {"code": "rate_limited", "message": "Too many login attempts. Try again shortly."})
    password = credentials.get("password", "").encode()
    for user_id, user in USERS.items():
        if user["email"] == email and secrets.compare_digest(user["password"].encode(), password):
            token = issue_session(user_id)
            return {"token": token, "user": {"id": user_id, "name": user["name"], "email": user["email"]}}
    raise HTTPException(401, {"code": "unauthorized", "message": "Invalid email or password"})


@app.get("/addresses")
def addresses(request: Request):
    user_id = current_user(request)
    return JSONResponse({"addresses": USERS[user_id]["addresses"]}, headers={"X-Twiggy-User": user_id})


def cart_view(cart):
    coupon = cart.get("coupon")
    restaurant_id = None
    items = []
    subtotal = 0
    for dish_id, qty in cart.get("items", {}).items():
        dish = DISH_BY_ID[dish_id]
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
        "restaurant_name": RESTAURANTS[restaurant_id]["name"] if restaurant_id else None,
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


@app.get("/cart")
def get_cart(user_id: str = Depends(current_user)):
    return cart_view(store.STATE["carts"].get(user_id, {}))


@app.post("/cart/items")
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
            active[idempotency_key] = now + 24 * 60 * 60
            changes.append(("add_keys", user_id, active))

        dish = DISH_BY_ID.get(dish_id)
        if dish is None:
            raise HTTPException(404, {"code": "not_found", "message": "Dish not found"})
        items = cart.get("items", {}).copy()
        if items and DISH_BY_ID[next(iter(items))]["restaurant_id"] != dish["restaurant_id"]:
            raise HTTPException(409, {"code": "different_restaurant", "message": "Clear the cart before adding from another restaurant"})
        items[dish_id] = items.get(dish_id, 0) + qty
        return save_cart(user_id, items, cart.get("coupon"), *changes)


@app.patch("/cart/items/{item_id}")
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


@app.delete("/cart/items/{item_id}")
def remove_cart_item(item_id: str, user_id: str = Depends(current_user)):
    return update_cart_item(item_id, 0, user_id)


@app.delete("/cart")
def clear_cart(user_id: str = Depends(current_user)):
    with store.LOCK:
        return save_cart(user_id, {}, None)


@app.post("/cart/coupon")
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


@app.post("/orders", status_code=201)
def place_order(address_id: str = Body(embed=True), user_id: str = Depends(current_user)):
    address = next((address for address in USERS[user_id]["addresses"] if address["id"] == address_id), None)
    if address is None:
        raise HTTPException(404, {"code": "not_found", "message": "Address not found"})
    with store.LOCK:
        cart = cart_view(store.STATE["carts"].get(user_id, {}))
        if not cart["items"]:
            raise HTTPException(422, {"code": "empty_cart", "message": "Add an item before placing an order"})
        restaurant = RESTAURANTS[cart["restaurant_id"]]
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


@app.get("/orders")
def list_orders(user_id: str = Depends(current_user)):
    orders = [order for order in store.STATE["orders"].values() if order["user_id"] == user_id]
    return {"orders": sorted(orders, key=lambda order: order["placed_at"], reverse=True)}


@app.get("/orders/{id}")
def order_details(id: str, user_id: str = Depends(current_user)):
    order = store.STATE["orders"].get(id)
    if order is None or order["user_id"] != user_id:
        raise HTTPException(404, {"code": "not_found", "message": "Order not found"})
    return order


@app.get("/orders/{id}/track")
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
