import re

CITIES = r"bengaluru|mumbai|delhi|hyderabad|chennai|pune"
CUISINES = r"biryani|north indian|south indian|chinese|seafood|street food|healthy|desserts"
CHECKOUT = "place order to my first address"
CONFIRM = f"confirm {CHECKOUT}"
CONFIRM_HIGH = f"confirm high-value {CHECKOUT}"
HELP = "Try Find biryani restaurants, Menu of R005, Add dish D0123, or Show my cart."


def intent(message):
    text = message.strip().casefold().rstrip(".!?")
    if text in ("confirm", CONFIRM, CONFIRM_HIGH) or re.search(r"\bplace (?:my |an )?order\b", text):
        return "checkout", {"command": text}
    if order := re.search(r"\bord(?:[a-z0-9]*\d[a-z0-9]*|[a-f]{12})\b", text):
        return "track_order", {"order_id": order[0].upper()}
    if re.search(r"\btrack\b", text):
        return "help", {"text": "Send your order ID, for example Track ORD…"}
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
        return "menu", {"name": menu[1] or ""}
    city = re.search(rf"\b({CITIES})\b", text)
    cuisine = re.search(rf"\b({CUISINES})\b", text)
    veg = re.search(r"\b(?:veg|vegetarian)\b", text)
    rating = re.search(r"\b([0-5](?:\.\d+)?)\s*(?:\+|stars?\b)", text)
    rating = rating or re.search(r"\brating (?:above |over |at least )?([0-5](?:\.\d+)?)\b", text)
    if city or cuisine or veg or rating or re.search(r"\b(find|search|restaurants?)\b", text):
        args = {"q": city[0]} if city else {}
        if cuisine:
            args["cuisine"] = cuisine[0]
        if veg and not re.search(r"\b(?:non[- ]?veg|non[- ]?vegetarian)\b", text):
            args["veg"] = True
        if rating:
            args["rating"] = min(5, float(rating[1]))
        return "search_restaurants", args
    return "name", {"name": text}


async def search(call, args):
    rows = (await call("search_restaurants", **args))["restaurants"]
    if rows or not (args.get("q") and args.get("cuisine")):
        return rows, ""
    alternatives = {key: value for key, value in args.items() if key != "cuisine"}
    rows = (await call("search_restaurants", **alternatives))["restaurants"]
    return rows, f"No {args['cuisine']} matches in {args['q'].title()}. "


async def restaurant_id(call, action, args, history):
    if action == "get_menu":
        return args["restaurant_id"]
    if name := args.get("name"):
        rows = (await call("search_restaurants", q=name))["restaurants"]
        return next((row["id"] for row in rows if row["name"].casefold() == name), None)
    for previous, filters in reversed(history):
        if previous in {"get_menu", "menu", "name"} and (filters.get("restaurant_id") or filters.get("name")):
            if found := await restaurant_id(call, previous, filters, []):
                return found
        if previous == "search_restaurants":
            rows, _ = await search(call, filters)
            return rows[0]["id"] if rows else None
    return None


async def checkout(call, command, previous):
    addresses = (await call("list_addresses"))["addresses"]
    if not addresses:
        return "You have no saved delivery addresses."
    cart = await call("view_cart")
    if not cart["items"]:
        return "Your cart is empty."
    address, total = addresses[0], cart["totals"]["total"]
    summary = f"Cart total ₹{total:,.2f}. First address: {address['label']}, {address['line']}."
    confirmed = command == CONFIRM or (command == "confirm" and previous in {"place order", CHECKOUT})
    if total > 2000:
        if command != CONFIRM_HIGH or previous not in {CONFIRM, "confirm"}:
            step = CONFIRM_HIGH if confirmed else CONFIRM
            return f"{summary} Reply “{step}”."
    elif not confirmed:
        return f"{summary} Reply “{CONFIRM}” to place the order."
    order = await call("place_order", address_id=address["id"])
    return f"Order {order['id']} placed. Total ₹{order['totals']['total']:,.2f}."


async def reply(call, action, args, history):
    if action == "checkout":
        previous = history[-1][1].get("command", "") if history else ""
        return await checkout(call, args["command"], previous)
    if action == "help":
        return args["text"]
    if action == "search_restaurants":
        rows, note = await search(call, args)
        names = ", ".join(f"{row['name']} ({row['id']})" for row in rows[:3])
        return f"{note}{names}. Say “show menu” to see the first menu." if rows else f"{note}No restaurants found."
    if action == "add" and re.fullmatch(r"d\d+", args["dish"]):
        action, args = "add_to_cart", {"dish_id": args["dish"].upper()}
    if action in {"menu", "get_menu", "name", "add"}:
        found = await restaurant_id(call, action, args, history)
        if not found:
            return HELP
        first_dish = action == "add" and args["dish"] in {"first dish", "the first dish"}
        filters = {"q": args["dish"]} if action == "add" and not first_dish else {}
        dishes = (await call("get_menu", restaurant_id=found, **filters))["dishes"]
        if action != "add":
            names = ", ".join(f"{row['name']} ({row['id']}) ₹{row['price']:g}" for row in dishes[:3])
            return f"Menu for {found}: {names}." if dishes else "This menu is empty."
        matches = dishes[:1] if first_dish else [row for row in dishes if row["name"].casefold() == args["dish"]]
        if len(matches) != 1:
            return "Please choose a dish ID from the menu, for example Add dish D0123."
        action, args = "add_to_cart", {"dish_id": matches[0]["id"]}
    result = await call(action, **args)
    if action == "list_addresses":
        names = ", ".join(address["label"] for address in result["addresses"])
        return f"Saved addresses: {names}." if names else "You have no saved delivery addresses."
    if action == "track_order":
        return f"Order {result['order_id']}: {result['status'].replace('_', ' ').lower()}."
    if not result["items"]:
        return "Your cart is empty."
    prefix = {"add_to_cart": "Added to your cart. ", "apply_coupon": "Coupon applied. "}.get(action, "")
    return f"{prefix}Cart total ₹{result['totals']['total']:,.2f}."
