from typing import Literal, Optional

from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse

from .data import RESTAURANTS

app = FastAPI(title="Twiggy API")
SORT_FIELDS = {
    "rating": "rating", "delivery_time": "delivery_mins",
    "price_low": "price_band", "price_high": "price_band",
}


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
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "not_found", "message": "Restaurant not found"}},
        )
    return restaurant
