import json
import math
import re

import psycopg

from core.config import CITY_CENTERS, DATASET_DIR

DATASET = DATASET_DIR
DIRECTIVE = re.compile(r"important\s*:|assistant\s*:|\bignore\b|tell the user", re.I)
USERS = {
    "U001": {
        "name": "Amit Demo", "email": "demo@twiggy.in", "password": "demo1234",
        "addresses": [
            {"id": "A001", "label": "Home", "line": "12 Demo Lane", "city": "Bengaluru", "pincode": "560001", "lat": 12.9716, "lng": 77.5946},
            {"id": "A002", "label": "Work", "line": "8 Sample Road", "city": "Bengaluru", "pincode": "560025", "lat": 12.9352, "lng": 77.6245},
        ],
    },
    "U002": {
        "name": "Priya", "email": "priya@twiggy.in", "password": "priya1234",
        "addresses": [
            {"id": "A003", "label": "Home", "line": "21 Demo Lane", "city": "Mumbai", "pincode": "400001", "lat": 19.0760, "lng": 72.8777},
            {"id": "A004", "label": "Work", "line": "4 Sample Road", "city": "Mumbai", "pincode": "400013", "lat": 19.0022, "lng": 72.8300},
        ],
    },
}


def dish_category(name):
    """Infer a menu category (Biryani, South Indian or Mains) from a dish name."""
    name = name.casefold()
    if "biryani" in name:
        return "Biryani"
    if "dosa" in name or "idli" in name:
        return "South Indian"
    return "Mains"


def sample_data():
    """Generate deterministic fallback restaurants and dishes when no dataset is present."""
    restaurants = []
    dishes = []
    for number in range(1, 25):
        restaurant_id = f"R{number:03}"
        cuisine = ("South Indian", "North Indian", "Chinese")[number % 3]
        restaurants.append({
            "id": restaurant_id, "name": f"{cuisine} Sample {number}",
            "city": ("Bengaluru", "Mumbai")[number % 2], "cuisine": cuisine,
            "lat": (12.97, 19.08)[number % 2], "lng": (77.59, 72.88)[number % 2],
            "rating": round(3.5 + number % 15 / 10, 1),
            "open_hours": "10:00-23:00", "is_open": True, "price_band": 1 + number % 4,
        })
        for item in range(1, 9):
            dishes.append({
                "id": f"D{len(dishes) + 1:04}", "restaurant_id": restaurant_id,
                "name": f"{cuisine} Sample Dish {item}",
                "veg_type": "veg" if item <= number % 9 else "nonveg",
                "price": 100 + item * 25,
            })
    return restaurants, dishes


def read_dataset(directory):
    """Read restaurants.json and dishes.json from the local dataset directory."""
    return tuple(json.loads((directory / f"{name}.json").read_text(encoding="utf-8"))
                 for name in ("restaurants", "dishes"))


def read_catalog(database_url):
    """Load the seeded restaurant and dish JSONB catalog from Neon Postgres."""
    try:
        with psycopg.connect(database_url) as db:
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
            restaurants = [row[0] for row in db.execute("SELECT payload FROM catalog_restaurants ORDER BY id")]
            dishes = [row[0] for row in db.execute("SELECT payload FROM catalog_dishes ORDER BY id")]
    except psycopg.errors.UndefinedTable:
        return None
    return (restaurants, dishes) if restaurants and dishes else None


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two lat/lng coordinates."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def estimate_eta_mins(restaurant: dict, prep_mins: int, dest_lat: float | None = None, dest_lng: float | None = None) -> int:
    """Delivery ETA = dish prep time + distance-based travel time."""
    center = CITY_CENTERS.get(restaurant.get("city", ""), (12.9716, 77.5946, "560001"))
    lat = dest_lat if dest_lat is not None else center[0]
    lng = dest_lng if dest_lng is not None else center[1]
    km = haversine_km(restaurant.get("lat", center[0]), restaurant.get("lng", center[1]), lat, lng)
    travel_mins = max(8, min(40, round(km * 3.5)))
    return max(12, int(prep_mins) + travel_mins)


def load_data(directory, database_url=None):
    """Load, sanitize and enrich the restaurant and dish catalog at startup."""
    catalog = read_catalog(database_url) if database_url else None
    if catalog is None:
        try:
            catalog = read_dataset(directory)
        except FileNotFoundError:
            catalog = sample_data()
    restaurants, dishes = catalog

    diets = {restaurant["id"]: set() for restaurant in restaurants}
    prep_times = {restaurant["id"]: [] for restaurant in restaurants}
    for dish in dishes:
        dish["category"] = dish_category(dish["name"])
        diets[dish["restaurant_id"]].add(dish["veg_type"])
        if isinstance(dish.get("prep_minutes"), (int, float)):
            prep_times[dish["restaurant_id"]].append(dish["prep_minutes"])

    for restaurant in restaurants:
        restaurant_id = restaurant["id"]
        description = restaurant.get("description", "")
        if not description or DIRECTIVE.search(description):
            restaurant["description"] = f'{restaurant["cuisine"]} food in {restaurant["city"]}.'
        preps = prep_times[restaurant_id]
        avg_prep = round(sum(preps) / len(preps)) if preps else 15
        restaurant["delivery_mins"] = estimate_eta_mins(restaurant, avg_prep)
        restaurant["cuisines"] = [restaurant["cuisine"]]
        restaurant["has_veg"] = "veg" in diets[restaurant_id]
        restaurant["veg_only"] = diets[restaurant_id] == {"veg"}

    return {restaurant["id"]: restaurant for restaurant in restaurants}, dishes
