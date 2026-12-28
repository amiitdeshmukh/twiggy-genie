"""Restaurant search with declarative filter relaxation and menu budget verification."""
from .rules import DISH_WORD_BY_CUISINE

# Each step drops one filter when the search returns zero rows.
RELAXATION_STEPS: tuple[tuple[str, str | None, str], ...] = (
    ("q", "cuisine", "Nothing matching in {value}, so here are the best options overall. "),
    ("rating", None, "None at that rating — here are the highest-rated instead. "),
    ("max_delivery_mins", None, "Nothing that fast right now — fastest available below. "),
)


async def _rows(call, filters: dict) -> list[dict]:
    """Call search_restaurants via MCP and return its restaurant list."""
    return (await call("search_restaurants", **filters))["restaurants"]


async def search(call, missing=None, budget=None, people=None, meal=None, mood=None, allergy_note=None, **filters):
    """Search with honest broadening. Returns (rows, lead, note)."""
    note = f"No {missing} in the Twiggy catalog yet — closest good options below. " if missing else ""
    if allergy_note:
        note = f"Heads-up: dishes containing {allergy_note} are blocked by your allergen guardrail — check safe alternatives below. " + note
    if mood:
        note = "Sorry it’s been rough — comfort food helps. " + note

    rows = await _rows(call, filters)
    for key, required_companion, template in RELAXATION_STEPS:
        if rows or key not in filters or (required_companion and required_companion not in filters):
            continue
        removed = filters.pop(key)
        rows = await _rows(call, filters)
        if rows:
            note += template.format(value=str(removed).title())

    if not rows and "cuisine" in filters:
        cuisine = filters.pop("cuisine")
        rows = await _rows(call, filters)
        if rows:
            note = f"No {cuisine} places match right now — closest good options: "
            return await _budget(call, rows, budget, filters), "Closest picks", note

    if not rows:
        return [], "", note

    label = "Comfort" if mood else filters.get("cuisine", "Restaurant")
    if meal:
        label = f"{'Veg ' if filters.get('veg') else ''}{meal}"
    elif filters.get("veg") and "cuisine" not in filters:
        label = "Veg"
    return await _budget(call, rows, budget, filters), f"{label.removesuffix('s')} picks", note


async def _budget(call, rows: list[dict], budget: int | None, filters: dict) -> list[dict]:
    """Enforce a rupee budget against real menu prices, not price bands."""
    if not budget or not rows:
        return rows
    dish_word = DISH_WORD_BY_CUISINE.get(filters.get("cuisine", ""), "")
    checked = []
    for row in rows[:8]:
        menu_args = {"restaurant_id": row["id"], "limit": 30}
        if dish_word:
            menu_args["q"] = dish_word
        if filters.get("veg"):
            menu_args["veg"] = True
        dishes = (await call("get_menu", **menu_args))["dishes"]
        if not dishes and dish_word:
            dishes = (await call("get_menu", restaurant_id=row["id"], limit=30))["dishes"]
        if dishes:
            checked.append({**row, "_dish": min(dishes, key=lambda d: d["price"])})

    within = [row for row in checked if row["_dish"]["price"] <= budget]
    if within:
        return sorted(within, key=lambda row: -row["rating"])
    if filters.get("sort") != "price_low":
        cheaper = await _rows(call, {**filters, "sort": "price_low"})
        return await _budget(call, cheaper, budget, {**filters, "sort": "price_low"})
    return sorted(checked, key=lambda row: row["_dish"]["price"]) or rows


def recommendations(rows: list[dict], lead: str, note: str = "", budget=None, people=None) -> str:
    """Format the top two restaurant picks and any budget/people notes as prose."""
    def describe(row: dict) -> str:
        """Format one restaurant's rating, ETA, price band and cheapest dish."""
        text = f"{row['name']} ({row['rating']}★, {row['delivery_mins']} min, {'₹' * row['price_band']}"
        if dish := row.get("_dish"):
            text += f", {dish['name']} ₹{dish['price']:,.0f}"
        return text + ")"

    picks = " and ".join(describe(row) for row in rows[:2])
    extra = ""
    if budget and rows and rows[0].get("_dish") and rows[0]["_dish"]["price"] > budget:
        extra = f" Nothing under ₹{budget} — cheapest I found is ₹{rows[0]['_dish']['price']:,.0f}."
    if people and people >= 2:
        extra += f" Good for {people} — add 2–3 dishes to share."
    return f"{note}{lead}: {picks}.{extra} Tap a place to open its menu, or say “open it”."
