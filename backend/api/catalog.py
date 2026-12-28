"""Catalog routes: restaurants and menus."""
from typing import Literal, Optional

from fastapi import APIRouter, Query

from services import catalog_service

router = APIRouter()


@router.get("/restaurants")
def list_restaurants(
    q: str = "",
    cuisine: str = "",
    veg: Optional[bool] = None,
    rating: float = Query(0, ge=0, le=5),
    max_delivery_mins: Optional[int] = Query(None, ge=0),
    max_price: Optional[int] = Query(None, ge=1),
    sort: Literal["rating", "delivery_time", "price_low", "price_high"] = "rating",
    limit: int = Query(20, ge=1),
    offset: int = Query(0, ge=0),
):
    """Search, filter, sort and paginate restaurants."""
    return catalog_service.search_restaurants(
        q=q, cuisine=cuisine, veg=veg, rating=rating,
        max_delivery_mins=max_delivery_mins, max_price=max_price, sort=sort, limit=limit, offset=offset,
    )


@router.get("/restaurants/{id}")
def restaurant_details(id: str):
    """Return full details for a single restaurant by ID."""
    return catalog_service.get_restaurant(id)


@router.get("/restaurants/{id}/menu")
def restaurant_menu(
    id: str,
    q: str = "",
    category: str = "",
    veg: bool = False,
    max_price: Optional[int] = Query(None, ge=1),
    limit: int = Query(20, ge=1),
    offset: int = Query(0, ge=0),
):
    """Return filtered and paginated menu dishes for a restaurant."""
    return catalog_service.get_menu(
        id, q=q, category=category, veg=veg, max_price=max_price, limit=limit, offset=offset,
    )
