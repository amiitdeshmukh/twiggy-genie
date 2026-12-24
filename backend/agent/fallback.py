import difflib
import re

CITIES = r"bengaluru|mumbai|delhi|hyderabad|chennai|pune"
# Order matters: a specific dish/cuisine beats a modifier (spicy biryani =
# Biryani, spicy chinese = Chinese, spicy alone = North Indian).
CRAVINGS = {
    "Biryani": "biryani|biryanis|pulao",
    "Chinese": "chinese|noodles|momos|hakka|schezwan|manchurian|ramen",
    "Desserts": ("sweet|sweets|dessert|desserts|mithaas|meetha|meethi|ice cream|cake|"
                 "brownie|gulab jamun|rasmalai|kulfi|chocolate|halwa|kheer"),
    "South Indian": "south indian|breakfast|dosa|idli|uttapam|sambar",
    "Street Food": "street food|snack|snacks|chaat|samosa|pav bhaji|vada pav",
    "Seafood": "seafood|fish|prawn|prawns|crab",
    "Healthy": "healthy|light|diet|salad|protein|quinoa",
    "North Indian": ("north indian|paneer|butter chicken|spicy|masaledar|teekha|"
                     "curry|tikka|kebab|dal makhani|thali"),
}
CHECKOUT = "place order to my first address"
# Vague or emotional asks get comfort picks, never an interrogation or a
# "couldn't find" for the whole sentence.
MOOD = (r"unhappy|sad|feeling down|down today|tired|stressed|stress|bored|"
        r"bad day|long day|comfort|cheer me|celebrat\w*|surprise me|"
        r"anything|whatever|you choose|you pick|don t know|not sure|no idea")
ADDRESS_CHECKOUT = re.compile(r"(?:confirm(?: high[ -]value)? )?place order to address (a\d+)")
HELP = ("I can find food by craving, cuisine or budget — try “something sweet”, "
        "“biryani under ₹300”, “veg dinner for 2”, or “show my cart”.")
FILLER = (r"\b(find|search for|search|show me|show|i want|i need|something|anything|"
          r"please|pls|give me|get me|order|food|eat|hungry|restaurants?|places?|"
          r"i'd like|i would like|can you|could you|can i get|for me|near me|"
          r"i am craving|i'm craving|i feel like|looking for|want|need|get)\b")
# Words worth splitting out of glued typing ("orderbiryani") and fuzzy-fixing.
VOCAB = ("order biryani veg vegetarian sweet spicy healthy chinese dessert dinner "
         "lunch breakfast chaat pizza burger track cart menu apply coupon "
         "biryani paneer dosa noodles momos salad thali kebab").split()
NUMBER_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6}


def normalize(message):
    text = message.strip().casefold().replace("₹", " rs ").replace("'", "")
    text = re.sub(r"(\d)\.(\d)", r"\1dot\2", text)
    text = re.sub(r"[^a-z0-9\s]", " ", text)
    words = []
    for token in text.split():
        # Split glued words: orderbiryani -> order biryani.
        while len(token) > 4:
            hit = next((w for w in VOCAB if w in token and w != token), None)
            if not hit:
                break
            head, _, tail = token.partition(hit)
            words.extend(part for part in (head, hit) if part)
            token = tail
        if token:
            words.append(token)
    fixed = []
    for token in words:
        if len(token) >= 5 and token not in VOCAB:
            close = difflib.get_close_matches(token, VOCAB, n=1, cutoff=0.78)
            token = close[0] if close else token
        fixed.append(token)
    return " ".join(fixed).replace("dot", ".")


def intent(message):
    if card := re.fullmatch(r"show menu of (.+) \((r\d+)\)", message.strip(), re.I | re.S):
        return "get_menu", {"restaurant_id": card[2].upper(), "name": card[1]}
    text = normalize(message)
    if text in {"confirm", "yes confirm"} or re.search(r"\bplace (?:my |an )?order\b", text):
        return "checkout", {"command": text}
    if ADDRESS_CHECKOUT.fullmatch(text) or text.startswith("confirm"):
        return "checkout", {"command": text}
    if order := re.search(r"\bord(?:[a-z0-9]*\d[a-z0-9]*|[a-f]{12})\b", text):
        return "track_order", {"order_id": order[0].upper()}
    if text in {"hi", "hello", "hey", "help"} or "what can you do" in text:
        return "help", {"text": f"Hi! {HELP}"}
    if re.search(r"\btrack\b", text):
        return "help", {"text": "Tap Orders below for your latest tracking, "
                                "or send me the order ID and I’ll check it here."}
    if text in {"yes", "yeah", "yep", "ok", "okay", "open it", "open", "show it"}:
        return "followup", {"kind": "menu"}
    if text in {"add that", "add it", "add this", "add the first one"}:
        return "add", {"dish": "first dish"}
    if add := re.fullmatch(r"add\s+(.+)", text):
        return "add", {"dish": add[1].removeprefix("dish ")}
    if coupon := re.search(r"\b(twiggy50|freedel|firstorder)\b", text):
        return "apply_coupon", {"code": coupon[0].upper()}
    if coupon := re.fullmatch(r"apply (?:coupon )?([\w-]+)", text):
        return "apply_coupon", {"code": coupon[1].upper()}
    if re.search(r"\boffers?\b|\bcoupons?\b", text) and not re.search(r"\bapply\b", text):
        return "help", {"text": "Today: TWIGGY50 — 50% off up to ₹100 · FREEDEL — free delivery · "
                                "FIRSTORDER — ₹75 off over ₹299. Add dishes, then say “apply TWIGGY50”."}
    if re.search(r"\baddresses?\b", text):
        return "list_addresses", {}
    if re.search(r"\bcart\b", text):
        return "view_cart", {}
    if restaurant := re.search(r"\br\d+\b", text):
        return "get_menu", {"restaurant_id": restaurant[0].upper()}
    if menu := re.search(r"\bmenu(?: (?:of|for|at) (.+))?$", text):
        return "menu", {"name": (menu[1] or "").removesuffix(" please")}
    return food_search(text)


def food_search(text):
    args = {}
    if budget := re.search(r"\b(?:under|below|max|upto|up to|within|less than)\s*(?:rs\s*)?(\d{2,5})\b", text):
        args["budget"] = int(budget[1])
    if people := re.search(r"\bfor\s+(\d+|one|two|three|four|five|six)\b", text):
        args["people"] = NUMBER_WORDS.get(people[1], None) or int(people[1])
    if city := re.search(rf"\b({CITIES})\b", text):
        args["q"] = city[0]
    if missing := re.search(r"\b(pizza|burger|sandwich|pasta|coffee)\b", text):
        args["missing"] = missing[0]
        args["cuisine"] = "Street Food"
    else:
        for cuisine, words in CRAVINGS.items():
            if re.search(rf"\b({cuisine.lower()}|{words})\b", text):
                args["cuisine"] = cuisine
                break
    if "cuisine" not in args and re.search(rf"\b({MOOD})\b", text):
        args["cuisine"] = "North Indian"
        args["mood"] = True
    meal = re.search(r"\b(dinner|lunch)\b", text)
    if meal and "cuisine" not in args:
        args["meal"] = meal[0]
        args["cuisine"] = "North Indian"
    if re.search(r"\bveg(?:etarian)?\b", text) and not re.search(r"\bnon veg(?:etarian)?\b", text):
        args["veg"] = True
    rating = re.search(r"\b([0-5](?:\.\d+)?)\s*(?:\+|stars?)\b", text)
    rating = rating or re.search(r"\brat(?:ing|ed) (?:above |over |at least )?([0-5](?:\.\d+)?)\b", text)
    if rating:
        args["rating"] = min(5, float(rating[1]))
    if re.search(r"\b(cheap|budget|pocket friendly)\b", text):
        args["sort"] = "price_low"
    elif re.search(r"\b(fast|quick|quickly)\b", text):
        args["sort"] = "delivery_time"
        args["max_delivery_mins"] = 35
    if "cuisine" not in args and "q" not in args:
        name = " ".join(re.sub(FILLER, "", text).split())
        name = re.sub(r"\b(under|below|rs|for|dinner|lunch|veg|vegetarian|cheap|fast|quick|"
                      r"pure|delivery|non|rated|rating|stars?)\b", "", name)
        name = " ".join(word for word in name.split() if not word.replace(".", "").isdigit())
        if name:
            return "name", {"name": name, **{k: args[k] for k in ("budget", "people", "veg") if k in args}}
        if not args:
            return "help", {"text": HELP}
    return "search_restaurants", args


async def _rows(call, filters):
    return (await call("search_restaurants", **filters))["restaurants"]


async def search(call, missing=None, budget=None, people=None, meal=None, mood=None, **filters):
    """Search with honest broadening. Returns (rows, lead, note)."""
    note = f"No {missing} in the Twiggy catalog yet — closest good options below. " if missing else ""
    if mood:
        note = "Sorry it’s been rough — comfort food helps. " + note
    rows = await _rows(call, filters)
    if not rows and "q" in filters and "cuisine" in filters:
        city = filters.pop("q").title()
        rows = await _rows(call, filters)
        if rows:
            note += f"Nothing matching in {city}, so here are the best options overall. "
    if not rows and "rating" in filters:
        filters.pop("rating")
        rows = await _rows(call, filters)
        if rows:
            note += "None at that rating — here are the highest-rated instead. "
    if not rows and "max_delivery_mins" in filters:
        filters.pop("max_delivery_mins")
        rows = await _rows(call, filters)
        if rows:
            note += "Nothing that fast right now — fastest available below. "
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
    lead = f"{label.removesuffix('s')} picks"
    return await _budget(call, rows, budget, filters), lead, note


async def _budget(call, rows, budget, filters):
    """Enforce a rupee budget against real menu prices, not price bands."""
    if not budget or not rows:
        return rows
    dish_word = {"Biryani": "biryani", "Desserts": "jamun"}.get(filters.get("cuisine"), "")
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
            cheapest = min(dishes, key=lambda dish: dish["price"])
            checked.append({**row, "_dish": cheapest})
    within = [row for row in checked if row["_dish"]["price"] <= budget]
    if within:
        return sorted(within, key=lambda row: -row["rating"])
    if filters.get("sort") != "price_low":
        cheaper = await _rows(call, {**filters, "sort": "price_low"})
        return await _budget(call, cheaper, budget, {**filters, "sort": "price_low"})
    return sorted(checked, key=lambda row: row["_dish"]["price"]) or rows


def recommendations(rows, lead, note="", budget=None, people=None):
    def describe(row):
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
    return (f"{note}{lead}: {picks}.{extra} "
            f"Tap a place to open its menu, or say “open it”.")


async def restaurant(call, action, args, history):
    if action == "get_menu":
        return {"id": args["restaurant_id"], "name": args.get("name")}
    if name := args.get("name"):
        rows = (await call("search_restaurants", q=name))["restaurants"]
        return next((row for row in rows if row["name"].casefold() == name), None)
    for previous, filters in reversed(history):
        if previous in {"get_menu", "menu", "name"} and (filters.get("restaurant_id") or filters.get("name")):
            if found := await restaurant(call, previous, filters, []):
                return found
        if previous == "search_restaurants":
            rows, _, _ = await search(call, **filters)
            return rows[0] if rows else None
    return None


async def checkout(call, command, previous):
    addresses = (await call("list_addresses"))["addresses"]
    if not addresses:
        return "You have no saved delivery addresses."
    selected = ADDRESS_CHECKOUT.fullmatch(command)
    address = next((row for row in addresses if row["id"].casefold() == selected[1]), None) if selected else addresses[0]
    if address is None:
        return "That delivery address isn’t in your saved addresses."
    cart = await call("view_cart")
    if not cart["items"]:
        return "Your cart is empty."
    total = cart["totals"]["total"]
    summary = f"Your total is ₹{total:,.2f}, delivered to {address['label']} ({address['line']})."
    review = f"place order to address {selected[1]}" if selected else CHECKOUT
    confirm, high = f"confirm {review}", f"confirm high value {review}"
    confirmed = command == confirm or (command == "confirm" and previous in {"place order", CHECKOUT})
    if total > 2000:
        if command != high or previous not in ({confirm} if selected else {confirm, "confirm"}):
            step = high if confirmed else confirm
            return f"{summary} Reply “{step}”."
    elif not confirmed:
        return f"{summary} Reply “{confirm}” to place the order."
    order = await call("place_order", address_id=address["id"])
    return f"Order placed! Your total is ₹{order['totals']['total']:,.2f}."


async def reply(call, action, args, history):
    if action == "checkout":
        previous = history[-1][1].get("command", "") if history else ""
        return await checkout(call, args["command"], previous)
    if action == "help":
        return args["text"]
    if action == "followup":
        action, args = "menu", {"name": ""}
    if action in {"search_restaurants", "name"}:
        budget, people = args.get("budget"), args.get("people")
        filters = {"q": args["name"]} if action == "name" else args
        if action == "name":
            filters.update({k: args[k] for k in ("veg", "budget", "people") if k in args})
        rows, lead, note = await search(call, **filters)
        if not rows:
            if action == "name":
                return (f"I couldn’t find “{args['name']}” in the catalog. "
                        f"Try a craving instead — sweet, biryani, chaat, healthy?")
            return "The catalog returned no restaurants. Try again shortly."
        if action == "search_restaurants" or rows[0]["name"].casefold() != args["name"]:
            return recommendations(rows, lead, note, budget, people)
        action, args = "get_menu", {"restaurant_id": rows[0]["id"], "name": rows[0]["name"]}
    if action == "add" and re.fullmatch(r"d\d+", args["dish"]):
        action, args = "add_to_cart", {"dish_id": args["dish"].upper()}
    if action in {"menu", "get_menu", "add"}:
        found = await restaurant(call, action, args, history)
        if not found:
            return HELP
        first_dish = action == "add" and args["dish"] in {"first dish", "the first dish"}
        filters = {"q": args["dish"]} if action == "add" and not first_dish else {}
        dishes = (await call("get_menu", restaurant_id=found["id"], **filters))["dishes"]
        if action != "add":
            if not dishes:
                return "This menu is empty."
            name = f" at {found['name']}" if found.get("name") else ""
            return f"Here’s the menu{name} — tap Add on anything you like."
        matches = dishes[:1] if first_dish else [row for row in dishes if row["name"].casefold() == args["dish"]]
        if len(matches) != 1:
            return "Tap Add on the dish you’d like from the menu."
        action, args = "add_to_cart", {"dish_id": matches[0]["id"]}
    try:
        result = await call(action, **args)
    except Exception as error:
        message = str(error).lower()
        if "already used" in message or "already redeemed" in message:
            code = args.get("code", "That coupon")
            return f"{code} is already used on this account — try FREEDEL or FIRSTORDER instead."
        if "empty" in message and action == "apply_coupon":
            return "Your cart is empty — add a dish first, then apply the coupon."
        raise
    if action == "list_addresses":
        names = ", ".join(address["label"] for address in result["addresses"])
        return f"Saved addresses: {names}." if names else "You have no saved delivery addresses."
    if action == "track_order":
        return "Here’s the latest on your order."
    if not result["items"]:
        return "Your cart is empty."
    prefix = "Coupon applied. " if action == "apply_coupon" else ""
    if action == "add_to_cart":
        item = next(row for row in result["items"] if row["id"] == args["dish_id"])
        prefix = f"Added {item['name']}. "
    return f"{prefix}Your cart total is ₹{result['totals']['total']:,.2f}."
