"""Table-driven intent parser for messy natural-language food queries."""
import difflib
import re
from typing import Callable

from .rules import (
    ADD_FIRST,
    ADDRESS_CHECKOUT,
    CARD_MENU,
    CITIES,
    CRAVINGS,
    FILLER,
    FOLLOWUP_YES,
    GREETINGS,
    HELP,
    MOOD,
    NUMBER_WORDS,
    OFFERS_TEXT,
    TRACK_HELP_TEXT,
    VOCAB,
)


def normalize(message: str) -> str:
    """Clean punctuation, split glued words and fuzzy-correct common food typos."""
    text = message.strip().casefold().replace("₹", " rs ").replace("'", "")
    text = re.sub(r"(\d)\.(\d)", r"\1dot\2", text)
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    words = []
    for token in text.split():
        while len(token) > 4:
            hit = next((w for w in VOCAB if w in token and w != token), None)
            if not hit:
                break
            head, _, tail = token.partition(hit)
            words.extend(part for part in (head, hit) if part)
            token = tail
        if token:
            words.append(token)
    fixed = [
        (difflib.get_close_matches(tok, VOCAB, n=1, cutoff=0.78) or [tok])[0]
        if len(tok) >= 5 and tok not in VOCAB else tok
        for tok in words
    ]
    return " ".join(fixed).replace("dot", ".")


IntentMatcher = Callable[[str], tuple[str, dict] | None]


def _match_checkout(text: str):
    """Detect checkout review or confirmation commands."""
    if (
        text in {"confirm", "yes confirm"}
        or re.search(r"\bplace (?:my |an )?order\b", text)
        or ADDRESS_CHECKOUT.fullmatch(text)
        or text.startswith("confirm")
    ):
        return "checkout", {"command": text}
    return None


def _match_track(text: str):
    """Detect order tracking requests with or without an explicit order ID."""
    if order := re.search(r"\bord(?:[a-z0-9]*\d[a-z0-9]*|[a-f]{12})\b", text):
        return "track_order", {"order_id": order[0].upper()}
    if re.search(r"\btrack\b", text):
        return "help", {"text": TRACK_HELP_TEXT}
    return None


def _match_simple_commands(text: str):
    """Match greetings, follow-ups, quantity edits, swaps and direct dish adds."""
    if text in GREETINGS or "what can you do" in text:
        return "help", {"text": f"Hi! {HELP}"}
    if text in FOLLOWUP_YES:
        return "followup", {"kind": "menu"}
    if qty_match := re.fullmatch(r"(?:make it|change quantity to|set qty to)\s+(\d+|one|two|three|four|five|six)", text):
        qty = NUMBER_WORDS.get(qty_match[1]) or int(qty_match[1])
        return "set_qty", {"qty": qty}
    if swap_match := re.match(r"(?:swap|replace)\s+(?:the\s+)?(.+?)\s+(?:for|with)\s+(.+)", text):
        return "swap", {"source": swap_match[1].strip(), "target": swap_match[2].strip()}
    if text in ADD_FIRST:
        return "add", {"dish": "first dish"}
    if add := re.fullmatch(r"add\s+(.+)", text):
        return "add", {"dish": add[1].removeprefix("dish ")}
    return None


def _match_coupon_or_offers(text: str):
    """Match coupon application commands and offer-list questions."""
    if coupon := re.search(r"\b(twiggy50|freedel|firstorder)\b", text):
        return "apply_coupon", {"code": coupon[0].upper()}
    if coupon := re.fullmatch(r"apply (?:coupon )?([\w-]+)", text):
        return "apply_coupon", {"code": coupon[1].upper()}
    if re.search(r"\boffers?\b|\bcoupons?\b", text) and not re.search(r"\bapply\b", text):
        return "help", {"text": OFFERS_TEXT}
    return None


def _match_account_or_menu(text: str):
    """Match address, cart, restaurant-ID and menu lookup requests."""
    if re.search(r"\baddresses?\b", text):
        return "list_addresses", {}
    if re.search(r"\bcart\b", text):
        return "view_cart", {}
    if restaurant := re.search(r"\br\d+\b", text):
        return "get_menu", {"restaurant_id": restaurant[0].upper()}
    if menu := re.search(r"\bmenu(?: (?:of|for|at) (.+))?$", text):
        return "menu", {"name": (menu[1] or "").removesuffix(" please")}
    return None


INTENT_MATCHERS: tuple[IntentMatcher, ...] = (
    _match_checkout,
    _match_track,
    _match_simple_commands,
    _match_coupon_or_offers,
    _match_account_or_menu,
)


def intent(message: str) -> tuple[str, dict]:
    """Classify a user message into an (action, args) tuple."""
    if card := CARD_MENU.fullmatch(message.strip()):
        return "get_menu", {"restaurant_id": card[2].upper(), "name": card[1]}
    text = normalize(message)
    for matcher in INTENT_MATCHERS:
        if matched := matcher(text):
            return matched
    return food_search(text)


def food_search(text: str) -> tuple[str, dict]:
    """Extract cuisine, city, diet, budget, allergy, rating and speed filters from text."""
    args: dict = {}
    if budget := re.search(r"\b(?:under|below|max|upto|up to|within|less than)\s*(?:rs\s*)?(\d{2,5})\b", text):
        args["budget"] = int(budget[1])
    elif budget := re.search(r"\b(\d{2,5})\s*(?:rs\s*)?(?:ke andar|tak|se kam)\b", text):
        args["budget"] = int(budget[1])
    if people := re.search(r"\bfor\s+(\d+|one|two|three|four|five|six)\b", text):
        args["people"] = NUMBER_WORDS.get(people[1]) or int(people[1])
    if city := re.search(rf"\b({CITIES})\b", text):
        args["q"] = city[0]

    if missing := re.search(r"\b(pizza|burger|sandwich|pasta|coffee)\b", text):
        args["missing"], args["cuisine"] = missing[0], "Street Food"
    else:
        for cuisine, words in CRAVINGS.items():
            if re.search(rf"\b({cuisine.lower()}|{words})\b", text):
                args["cuisine"] = cuisine
                break

    if "cuisine" not in args and re.search(rf"\b({MOOD})\b", text):
        args["cuisine"], args["mood"] = "North Indian", True
    if "cuisine" not in args and (meal := re.search(r"\b(dinner|lunch)\b", text)):
        args["meal"], args["cuisine"] = meal[0], "North Indian"
    if re.search(r"\bveg(?:etarian)?\b", text) and not re.search(r"\bnon veg(?:etarian)?\b", text):
        args["veg"] = True
    if allergy := re.search(r"\b(?:allergic to|no|without|avoid)\s+(peanuts?|dairy|milk|eggs?|gluten|shellfish|soy|soya|nuts?)\b", text):
        args["allergy_note"] = allergy[1]
    elif re.search(r"\b(prawn|prawns|shrimp|crab|egg fried rice)\b", text):
        args["allergy_note"] = "shellfish" if "egg" not in text else "egg"

    rating = re.search(r"\b([0-5](?:\.\d+)?)\s*(?:\+|stars?)\b", text) or re.search(
        r"\brat(?:ing|ed) (?:above |over |at least )?([0-5](?:\.\d+)?)\b", text
    )
    if rating:
        args["rating"] = min(5, float(rating[1]))

    if re.search(r"\b(cheap|budget|pocket friendly|sasta)\b", text):
        args["sort"] = "price_low"
    elif re.search(r"\b(fast|quick|quickly|jaldi)\b", text):
        args["sort"], args["max_delivery_mins"] = "delivery_time", 35

    if "cuisine" not in args and "q" not in args:
        name = " ".join(re.sub(FILLER, "", text).split())
        name = re.sub(
            r"\b(under|below|rs|for|dinner|lunch|veg|vegetarian|cheap|fast|quick|"
            r"pure|delivery|non|rated|rating|stars?)\b",
            "",
            name,
        )
        name = " ".join(w for w in name.split() if not w.replace(".", "").isdigit())
        if name:
            return "name", {"name": name, **{k: args[k] for k in ("budget", "people", "veg") if k in args}}
        if not args:
            return "help", {"text": HELP}
    return "search_restaurants", args
