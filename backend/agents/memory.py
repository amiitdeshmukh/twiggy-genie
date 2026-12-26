"""Long-term user preference memory backed by LangGraph's BaseStore interface.

Uses InMemoryStore hydrated from persisted order history (swap for PostgresStore
for multi-worker deployments without changing any graph code).
"""
import sys
from collections import Counter

from langgraph.store.memory import InMemoryStore

MEMORY_STORE = InMemoryStore()


def sync_user_preferences(user_id: str | None) -> str:
    """Hydrate LangGraph store from the user's past orders and return a summary string."""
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
                })
        except Exception:
            pass

    item = MEMORY_STORE.get(namespace, "preferences")
    if not item or not isinstance(item.value, dict):
        return ""
    prefs = item.value
    parts = []
    if prefs.get("favourite_restaurant"):
        parts.append(f"often orders from {prefs['favourite_restaurant']}")
    if prefs.get("favourite_dish"):
        parts.append(f"favourite dish: {prefs['favourite_dish']}")
    return "; ".join(parts)
