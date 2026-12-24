import json
import re
from pathlib import Path

DATASET = Path(__file__).resolve().parents[3] / "dataset/twiggy_genie_v1"
DIRECTIVE = re.compile(r"important\s*:|assistant\s*:|\bignore\b|tell the user", re.I)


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


def load_data(directory):
    try:
        restaurants = json.loads((directory / "restaurants.json").read_text(encoding="utf-8"))
        dishes = json.loads((directory / "dishes.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        restaurants, dishes = sample_data()

    diets = {restaurant["id"]: set() for restaurant in restaurants}
    for dish in dishes:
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


RESTAURANTS, DISHES = load_data(DATASET)
