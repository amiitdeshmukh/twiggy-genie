"""Action handlers and dispatch table for fallback replies."""
import re

from .rules import ADDRESS_CHECKOUT, CHECKOUT, HELP
from .search import recommendations, search


async def _find_restaurant(call, action: str, args: dict, history: list) -> dict | None:
    """Resolve the target restaurant from args or prior conversation history."""
    if action == "get_menu":
        return {"id": args["restaurant_id"], "name": args.get("name")}
    if name := args.get("name"):
        rows = (await call("search_restaurants", q=name))["restaurants"]
        return next((row for row in rows if row["name"].casefold() == name), None)
    for previous, filters in reversed(history):
        if previous in {"get_menu", "menu", "name"} and (filters.get("restaurant_id") or filters.get("name")):
            if found := await _find_restaurant(call, previous, filters, []):
                return found
        if previous == "search_restaurants":
            rows, _, _ = await search(call, **filters)
            return rows[0] if rows else None
    return None


async def handle_checkout(call, args: dict, history: list) -> str:
    """Run two-step (and >₹2,000) confirmation before calling preview_order and place_order."""
    command = args["command"]
    previous = history[-1][1].get("command", "") if history else ""
    addresses = (await call("list_addresses"))["addresses"]
    if not addresses:
        return "You have no saved delivery addresses."
    selected = ADDRESS_CHECKOUT.fullmatch(command)
    address = (
        next((row for row in addresses if row["id"].casefold() == selected[1]), None)
        if selected else addresses[0]
    )
    if address is None:
        return "That delivery address isn’t in your saved addresses."
    cart = await call("view_cart")
    if not cart["items"]:
        return "Your cart is empty."
    total = cart["totals"]["total"]
    summary = f"Your total is ₹{total:,.2f}, delivered to {address['label']} ({address['line']})."
    review = f"place order to address {selected[1]}" if selected else CHECKOUT
    confirm, high = f"confirm {review}", f"confirm high value {review}"
    confirmed = (
        (command == confirm and previous in {"place order", review, CHECKOUT})
        or (command == "confirm" and previous in {"place order", CHECKOUT})
    )
    if total > 2000:
        if command != high or previous not in ({confirm} if selected else {confirm, "confirm"}):
            return f"{summary} Reply “{high if confirmed else confirm}”."
    elif not confirmed:
        return f"{summary} Reply “{confirm}” to place the order."
    preview = await call("preview_order", address_id=address["id"])
    order = await call("place_order", confirmation_id=preview["confirmation_id"], confirm_high_value=total > 2000)
    return f"Order placed! Your total is ₹{order['totals']['total']:,.2f}."


async def handle_set_qty(call, args: dict) -> str:
    """Update the last cart item's quantity or ask a clarifying question if empty."""
    cart = await call("view_cart")
    if not cart.get("items"):
        return f"Which dish would you like {args['qty']} of? Your cart is empty right now."
    target = cart["items"][-1]
    updated = await call("update_cart_item", item_id=target["id"], qty=args["qty"])
    return f"Updated {target['name']} to {args['qty']}. Your cart total is ₹{updated['totals']['total']:,.2f}."


async def handle_swap(call, args: dict) -> str:
    """Safely swap a named cart dish by adding the replacement before removing the old item."""
    cart = await call("view_cart")
    if not cart.get("items") or not cart.get("restaurant_id"):
        return f"Your cart is empty — which restaurant would you like {args['target']} from?"
    source = args.get("source", "").casefold()
    if source in ("", "it", "that", "this", "the dish"):
        current = cart["items"][-1]
    else:
        current = next((item for item in cart["items"] if source in item["name"].casefold()), None)
        if current is None:
            return f"I couldn’t find “{args['source']}” in your cart — which item would you like to swap?"
    menu = (await call("get_menu", restaurant_id=cart["restaurant_id"], limit=30))["dishes"]
    target = args["target"].casefold()
    less_spicy = "less spicy" in target or "mild" in target
    candidates = [
        d for d in menu
        if d["id"] != current["id"]
        and (d.get("spice_level", 3) <= 2 if less_spicy else target in d["name"].casefold())
    ]
    if not candidates:
        return f"I couldn’t find “{args['target']}” on {cart['restaurant_name']}’s menu — which dish would you like instead?"
    replacement = candidates[0]
    # Add replacement first so a guardrail failure never drops the user's original item.
    await call("add_to_cart", dish_id=replacement["id"], qty=current["qty"])
    updated = await call("remove_from_cart", item_id=current["id"])
    return f"Swapped {current['name']} for {replacement['name']}. Your cart total is ₹{updated['totals']['total']:,.2f}."


async def _run_tool(call, action: str, args: dict) -> str:
    """Invoke a single MCP tool and turn its result or error into a friendly reply."""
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
        names = ", ".join(a["label"] for a in result["addresses"])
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


async def handle_menu_or_add(call, action: str, args: dict, history: list) -> str:
    """Fetch a restaurant's menu or add a named/first dish from it."""
    if action == "add" and re.fullmatch(r"d\d+", args["dish"]):
        return await _run_tool(call, "add_to_cart", {"dish_id": args["dish"].upper()})
    found = await _find_restaurant(call, action, args, history)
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
    return await _run_tool(call, "add_to_cart", {"dish_id": matches[0]["id"]})


async def handle_search(call, action: str, args: dict, history: list) -> str:
    """Run a restaurant or name search and return recommendations or its menu."""
    budget, people = args.get("budget"), args.get("people")
    filters = {"q": args["name"], **{k: args[k] for k in ("veg", "budget", "people") if k in args}} if action == "name" else args
    rows, lead, note = await search(call, **filters)
    if not rows:
        if action == "name":
            return f"I couldn’t find “{args['name']}” in the catalog. Try a craving instead — sweet, biryani, chaat, healthy?"
        return "The catalog returned no restaurants. Try again shortly."
    if action == "search_restaurants" or rows[0]["name"].casefold() != args["name"]:
        return recommendations(rows, lead, note, budget, people)
    return await handle_menu_or_add(call, "get_menu", {"restaurant_id": rows[0]["id"], "name": rows[0]["name"]}, history)


async def _return(text: str) -> str:
    """Async helper returning a static text reply for the dispatch table."""
    return text


async def reply(call, action: str, args: dict, history: list) -> str:
    """Dispatch a parsed fallback intent to its handler and return the text reply."""
    dispatch = {
        "checkout": lambda: handle_checkout(call, args, history),
        "help": lambda: _return(args["text"]),
        "followup": lambda: handle_menu_or_add(call, "menu", {"name": ""}, history),
        "set_qty": lambda: handle_set_qty(call, args),
        "swap": lambda: handle_swap(call, args),
        "search_restaurants": lambda: handle_search(call, action, args, history),
        "name": lambda: handle_search(call, action, args, history),
        "menu": lambda: handle_menu_or_add(call, action, args, history),
        "get_menu": lambda: handle_menu_or_add(call, action, args, history),
        "add": lambda: handle_menu_or_add(call, action, args, history),
    }
    handler = dispatch.get(action)
    return await (handler() if handler else _run_tool(call, action, args))
