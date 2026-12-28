"""Long-term user preference & dated order memory backed by LangGraph's BaseStore.

Uses InMemoryStore hydrated from persisted order history (swap for PostgresStore
for multi-worker deployments without changing any graph code).
"""
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone

from langgraph.store.memory import InMemoryStore

IST = timezone(timedelta(hours=5, minutes=30))
MEMORY_STORE = InMemoryStore()


def _format_order_line(order: dict) -> str:
    """Format one past order with IST weekday, date, items, restaurant and total."""
    dt = datetime.fromtimestamp(order.get("placed_at", 0), tz=IST)
    date_str = dt.strftime("%a %d %b %Y, %I:%M %p IST")
    items = ", ".join(f"{i['qty']}x {i['name']}" for i in order.get("items", []))
    total = order.get("totals", {}).get("total", 0)
    return f"- {date_str}: {items} from {order.get('restaurant_name', 'Unknown')} (₹{total:.2f}, {order.get('status', 'PLACED')}, ID {order.get('id')})"


def sync_user_preferences(user_id: str | None) -> str:
    """Hydrate LangGraph store from the user's past orders (last 10 with IST dates)."""
    if not user_id:
        return ""
    namespace = ("users", user_id)
    if "db.store" in sys.modules:
        try:
            from services import order_service

            orders = order_service.list_orders(user_id).get("orders", [])
            if orders:
                top_rest = Counter(o["restaurant_name"] for o in orders if o.get("restaurant_name")).most_common(1)
                top_dish = Counter(i["name"] for o in orders for i in o.get("items", [])).most_common(1)
                MEMORY_STORE.put(namespace, "preferences", {
                    "favourite_restaurant": top_rest[0][0] if top_rest else None,
                    "favourite_dish": top_dish[0][0] if top_dish else None,
                    "order_count": len(orders),
                    "recent_orders": [_format_order_line(o) for o in orders[:10]],
                })
        except Exception:
            pass
    return format_memory_note(MEMORY_STORE, user_id)


def format_memory_note(store, user_id: str | None) -> str:
    """Build the system-prompt memory block from LangGraph BaseStore."""
    today = datetime.now(tz=IST).strftime("%A, %d %b %Y (%I:%M %p IST)")
    if not user_id:
        return f"Current date/time: {today}."
    item = store.get(("users", user_id), "preferences")
    if not item or not isinstance(item.value, dict):
        return f"Current date/time: {today}. No past orders on this account yet."
    prefs = item.value
    lines = [f"Current date/time: {today}."]
    summary = [p for p in (
        f"often orders from {prefs['favourite_restaurant']}" if prefs.get("favourite_restaurant") else "",
        f"favourite dish: {prefs['favourite_dish']}" if prefs.get("favourite_dish") else "",
    ) if p]
    if summary:
        lines.append("Preferences: " + "; ".join(summary) + ".")
    if prefs.get("recent_orders"):
        lines.append("Recent orders (newest first):\n" + "\n".join(prefs["recent_orders"]))
    return "\n".join(lines)
