"""Code-level safety guardrails: allergen and dietary enforcement (never prompt-only)."""
from core.errors import BusinessRuleError

# Normalize common plurals/synonyms from user profiles to dataset allergen keys.
ALLERGEN_ALIASES: dict[str, str] = {
    "peanuts": "peanut",
    "peanut": "peanut",
    "nuts": "tree_nut",
    "tree_nuts": "tree_nut",
    "tree nut": "tree_nut",
    "tree_nut": "tree_nut",
    "almond": "tree_nut",
    "cashew": "tree_nut",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "eggs": "egg",
    "egg": "egg",
    "gluten": "gluten",
    "wheat": "gluten",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "soy": "soy",
    "soya": "soy",
}


def normalize_allergens(raw: list[str] | None) -> list[str]:
    """Map user-entered allergen names and plurals to canonical dataset keys."""
    result: list[str] = []
    for item in raw or []:
        key = item.strip().casefold().replace("-", "_")
        canonical = ALLERGEN_ALIASES.get(key, key)
        if canonical and canonical not in result:
            result.append(canonical)
    return result


def enforce_dish_safety(profile: dict | None, dish: dict) -> None:
    """Reject any dish that violates the user's allergens or dietary preference."""
    if not profile:
        return

    user_allergens = set(normalize_allergens(profile.get("allergens")))
    dish_allergens = set(normalize_allergens(dish.get("allergens")))
    conflicts = sorted(user_allergens & dish_allergens)
    if conflicts:
        joined = ", ".join(conflicts)
        raise BusinessRuleError(
            "allergen_conflict",
            f"Cannot add {dish['name']}: contains {joined}, which is in your allergen list.",
        )

    diet = (profile.get("diet") or "nonveg").strip().casefold()
    veg_type = (dish.get("veg_type") or "veg").strip().casefold()
    if diet == "jain":
        if veg_type != "veg" or not dish.get("jain_friendly"):
            raise BusinessRuleError(
                "diet_conflict",
                f"Cannot add {dish['name']}: not Jain-friendly.",
            )
    elif diet == "veg":
        if veg_type != "veg":
            raise BusinessRuleError(
                "diet_conflict",
                f"Cannot add {dish['name']}: not vegetarian.",
            )
    elif diet == "eggetarian":
        if veg_type not in ("veg", "egg"):
            raise BusinessRuleError(
                "diet_conflict",
                f"Cannot add {dish['name']}: not suitable for an eggetarian diet.",
            )
