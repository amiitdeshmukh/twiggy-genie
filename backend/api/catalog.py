from fastapi import APIRouter, HTTPException, Query
from typing import Literal, Optional

from . import store
from .data import DATASET, load_data

RESTAURANTS, DISHES = load_data(DATASET, store.DATABASE_URL)
DISH_BY_ID = {dish["id"]: dish for dish in DISHES}
SORT_FIELDS = {
    "rating": "rating", "delivery_time": "delivery_mins",
    "price_low": "price_band", "price_high": "price_band",
}

router = APIRouter()


@router.get("/restaurants")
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


@router.get("/restaurants/{id}")
def restaurant_details(id: str):
    restaurant = RESTAURANTS.get(id)
    if restaurant is None:
        raise HTTPException(404, {"code": "not_found", "message": "Restaurant not found"})
    return restaurant


@router.get("/restaurants/{id}/menu")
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
