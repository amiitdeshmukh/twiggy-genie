import json
import re
from pathlib import Path

import psycopg

DATASET = Path(__file__).resolve().parents[3] / "dataset/twiggy_genie_v1"
DIRECTIVE = re.compile(r"important\s*:|assistant\s*:|\bignore\b|tell the user", re.I)
USERS = {
    "U001": {
        "name": "Amit Demo", "email": "demo@twiggy.in", "password": "demo1234",
        "addresses": [
            {"id": "A001", "label": "Home", "line": "12 Demo Lane", "city": "Bengaluru", "pincode": "560001"},
            {"id": "A002", "label": "Work", "line": "8 Sample Road", "city": "Bengaluru", "pincode": "560025"},
        ],
    },
    "U002": {
        "name": "Priya", "email": "priya@twiggy.in", "password": "priya1234",
        "addresses": [
            {"id": "A003", "label": "Home", "line": "21 Demo Lane", "city": "Mumbai", "pincode": "400001"},
            {"id": "A004", "label": "Work", "line": "4 Sample Road", "city": "Mumbai", "pincode": "400013"},
        ],
    },
}


def dish_category(name):
    name = name.casefold()
    if "biryani" in name:
        return "Biryani"
    if "dosa" in name or "idli" in name:
        return "South Indian"
    return "Mains"


def sample_data():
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
    return tuple(json.loads((directory / f"{name}.json").read_text(encoding="utf-8"))
                 for name in ("restaurants", "dishes"))


def read_catalog(database_url):
    try:
        with psycopg.connect(database_url) as db:
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
            restaurants = [row[0] for row in db.execute("SELECT payload FROM catalog_restaurants ORDER BY id")]
            dishes = [row[0] for row in db.execute("SELECT payload FROM catalog_dishes ORDER BY id")]
    except psycopg.errors.UndefinedTable:
        return None
    return (restaurants, dishes) if restaurants and dishes else None


def load_data(directory, database_url=None):
    catalog = read_catalog(database_url) if database_url else None
    if catalog is None:
        try:
            catalog = read_dataset(directory)
        except FileNotFoundError:
            catalog = sample_data()
    restaurants, dishes = catalog

    diets = {restaurant["id"]: set() for restaurant in restaurants}
    for dish in dishes:
        dish["category"] = dish_category(dish["name"])
        diets[dish["restaurant_id"]].add(dish["veg_type"])

    for restaurant in restaurants:
        restaurant_id = restaurant["id"]
        description = restaurant.get("description", "")
        if not description or DIRECTIVE.search(description):
            restaurant["description"] = f'{restaurant["cuisine"]} food in {restaurant["city"]}.'
        restaurant["delivery_mins"] = 20 + int(restaurant_id[1:]) % 36
        restaurant["cuisines"] = [restaurant["cuisine"]]
        restaurant["has_veg"] = "veg" in diets[restaurant_id]
        restaurant["veg_only"] = diets[restaurant_id] == {"veg"}

    return {restaurant["id"]: restaurant for restaurant in restaurants}, dishes
