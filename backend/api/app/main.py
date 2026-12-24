import secrets
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse

from .data import DISHES, RESTAURANTS, USERS

app = FastAPI(title="Twiggy API")
TOKENS = {}
SORT_FIELDS = {
    "rating": "rating", "delivery_time": "delivery_mins",
    "price_low": "price_band", "price_high": "price_band",
}


@app.exception_handler(HTTPException)
async def api_error(request: Request, error: HTTPException):
    return JSONResponse(status_code=error.status_code, content={"error": error.detail})


def current_user(request: Request):
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    user_id = TOKENS.get(token.strip()) if scheme.casefold() == "bearer" else None
    if user_id is None:
        raise HTTPException(401, {"code": "unauthorized", "message": "Valid Bearer token required"})
    return USERS[user_id]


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


@app.post("/auth/login")
def login(credentials: dict[str, str]):
    email = credentials.get("email", "").strip().casefold()
    password = credentials.get("password", "").encode()
    for user_id, user in USERS.items():
        if user["email"] == email and secrets.compare_digest(user["password"].encode(), password):
            token = secrets.token_hex(32)
            TOKENS[token] = user_id
            return {"token": token, "user": {"id": user_id, "name": user["name"], "email": user["email"]}}
    raise HTTPException(401, {"code": "unauthorized", "message": "Invalid email or password"})


@app.get("/addresses")
def addresses(request: Request):
    return {"addresses": current_user(request)["addresses"]}
