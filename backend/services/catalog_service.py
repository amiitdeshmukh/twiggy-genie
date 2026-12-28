"""Restaurant and menu search over the loaded catalog."""
from typing import Optional

from db.data import DATASET, load_data
from core.config import SORT_FIELDS
from core.errors import NotFoundError
from db import connection as db_conn

RESTAURANTS, DISHES = load_data(DATASET, db_conn.DATABASE_URL)
DISH_BY_ID = {dish["id"]: dish for dish in DISHES}


def search_restaurants(
    *,
    q: str = "",
    cuisine: str = "",
    veg: Optional[bool] = None,
    rating: float = 0,
    max_delivery_mins: Optional[int] = None,
    max_price: Optional[int] = None,
    sort: str = "rating",
    limit: int = 20,
    offset: int = 0,
) -> dict:
    """Filter, sort and paginate restaurants by query, cuisine, diet, rating, ETA and max price."""
    q, cuisine = q.strip().casefold(), cuisine.strip().casefold()
    affordable = (
        {d["restaurant_id"] for d in DISHES if d.get("price", 0) <= max_price}
        if max_price is not None else None
    )
    matches = [
        r for r in RESTAURANTS.values()
        if (not q or any(q in r[field].casefold() for field in ("name", "cuisine", "city")))
        and (not cuisine or cuisine == r["cuisine"].casefold())
        and (veg is None or r["has_veg"] == veg)
        and r["rating"] >= rating
        and (max_delivery_mins is None or r["delivery_mins"] <= max_delivery_mins)
        and (affordable is None or r["id"] in affordable)
    ]
    matches.sort(key=lambda r: r[SORT_FIELDS[sort]], reverse=sort in ("rating", "price_high"))
    return {"restaurants": matches[offset:offset + limit], "total": len(matches)}


def get_restaurant(restaurant_id: str) -> dict:
    """Look up a restaurant by ID or raise NotFoundError."""
    restaurant = RESTAURANTS.get(restaurant_id)
    if restaurant is None:
        raise NotFoundError("Restaurant not found")
    return restaurant


def get_menu(
    restaurant_id: str,
    *,
    q: str = "",
    category: str = "",
    veg: bool = False,
    max_price: Optional[int] = None,
    limit: int = 20,
    offset: int = 0,
) -> dict:
    """Filter and paginate a restaurant's dishes by name, category, veg and max price."""
    get_restaurant(restaurant_id)
    q, category = q.strip().casefold(), category.strip().casefold()
    matches = [
        dish for dish in DISHES
        if dish["restaurant_id"] == restaurant_id
        and q in dish["name"].casefold()
        and (not category or category == dish["category"].casefold())
        and (not veg or dish["veg_type"] == "veg")
        and (max_price is None or dish.get("price", 0) <= max_price)
    ]
    return {"restaurant_id": restaurant_id, "dishes": matches[offset:offset + limit], "total": len(matches)}
