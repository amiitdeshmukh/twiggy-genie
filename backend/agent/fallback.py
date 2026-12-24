import re

CITIES = r"bengaluru|mumbai|delhi|hyderabad|chennai|pune"
CRAVINGS = {
    "Biryani": "biryanis",
    "South Indian": "breakfast|dosa|idli",
    "Chinese": "noodles|momos",
    "Seafood": "fish|prawn|prawns",
    "Street Food": "snack|snacks|chaat",
    "North Indian": "paneer|butter chicken|spicy|masaledar|teekha",
    "Healthy": "light|diet|salad|protein",
    "Desserts": ("sweet|sweets|dessert|mithaas|meetha|meethi|ice cream|cake|brownie|"
                 "gulab jamun|rasmalai|kulfi|chocolate"),
}
CHECKOUT = "place order to my first address"
ADDRESS_CHECKOUT = re.compile(r"(?:confirm(?: high-value)? )?place order to address (a\d+)")
HELP = "Try: something sweet, spicy biryani, healthy lunch, or show my cart."
FILLER = (r"\b(find|search for|search|show me|i want|something|please|give me|order|food|"
          r"restaurants?|i'd like|can you|can i get|i am craving|i'm craving|i feel like)\b")


def intent(message):
    if card := re.fullmatch(r"show menu of (.+) \((r\d+)\)", message.strip(), re.I | re.S):
        return "get_menu", {"restaurant_id": card[2].upper(), "name": card[1]}
    text = message.strip().casefold().rstrip(".!?")
    if text == "confirm" or re.search(r"\bplace (?:my |an )?order\b", text):
        return "checkout", {"command": text}
    if order := re.search(r"\bord(?:[a-z0-9]*\d[a-z0-9]*|[a-f]{12})\b", text):
        return "track_order", {"order_id": order[0].upper()}
    if re.search(r"\btrack\b", text):
        return "help", {"text": "Send your order ID or choose Track my last order in Genie."}
    if add := re.fullmatch(r"add\s+(.+)", text):
        return "add", {"dish": add[1].removeprefix("dish ")}
    if coupon := re.search(r"\b(twiggy50|freedel|firstorder)\b", text):
        return "apply_coupon", {"code": coupon[0].upper()}
    if coupon := re.fullmatch(r"apply (?:coupon )?([\w-]+)", text):
        return "apply_coupon", {"code": coupon[1].upper()}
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
    if re.search(r"\bveg(?:etarian)?\b", text) and not re.search(r"\bnon[- ]?veg(?:etarian)?\b", text):
        args["veg"] = True
    rating = re.search(r"\b([0-5](?:\.\d+)?)\s*(?:\+|stars?\b)", text)
    rating = rating or re.search(r"\brating (?:above |over |at least )?([0-5](?:\.\d+)?)\b", text)
    if rating:
        args["rating"] = min(5, float(rating[1]))
    if re.search(r"\b(cheap|budget|pocket[- ]friendly|under\s*₹?\s*\d+)\b", text):
        args["sort"] = "price_low"
    elif re.search(r"\b(fast|quick)\b", text):
        args["sort"] = "delivery_time"
    if not args:
        name = " ".join(re.sub(FILLER, "", text).split()).strip(", ")
        if name and name == text:
            return "name", {"name": name}
        if name:
            args["q"] = name
    return "search_restaurants", args


async def search(call, missing=None, **filters):
    note = f"No {missing} in the Twiggy catalog yet. " if missing else ""
    dropped = []
    while True:
        rows = (await call("search_restaurants", **filters))["restaurants"]
        if rows or not filters:
            break
        if "q" in filters:
            dropped.append(filters.pop("q").title())
        elif "cuisine" in filters:
            dropped.append(filters.pop("cuisine"))
        else:
            dropped.extend(key for key in filters if key != "sort")
            filters.clear()
    if dropped:
        note += f"I found matches after dropping {', '.join(dropped)} from the search. "
    if filters.get("sort") == "price_low":
        note += "I can rank by price band but can’t enforce a rupee limit. "
    elif filters.get("sort") == "delivery_time":
        note += "Fastest delivery first. "
    label = "Top-rated" if dropped and not filters else filters.get("cuisine", "Restaurant")
    return rows, f"{note}{label.removesuffix('s')} picks"


def recommendations(rows, lead):
    picks = " and ".join(
        f"{row['name']} ({row['rating']}★, {row['delivery_mins']} min, {'₹' * row['price_band']})"
        for row in rows[:2]
    )
    return f"{lead}: {picks}. Want me to open {rows[0]['name']}’s menu?"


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
            rows, _ = await search(call, **filters)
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
    confirm, high = f"confirm {review}", f"confirm high-value {review}"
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
    if action in {"search_restaurants", "name"}:
        filters = {"q": args["name"]} if action == "name" else args
        rows, lead = await search(call, **filters)
        if not rows:
            return "The catalog returned no restaurants. Try again shortly."
        if action == "search_restaurants" or rows[0]["name"].casefold() != args["name"]:
            return recommendations(rows, lead)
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
    result = await call(action, **args)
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
