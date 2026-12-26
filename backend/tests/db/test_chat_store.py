"""Tests for dedicated chat_messages table: per-user isolation, 30-day retention & clear."""
from time import time


def test_chat_history_persists_isolates_prunes_30_days_and_clears(cart):
    from db import chat_store

    now = time()
    # Save one 31-day-old turn (should be pruned) and one recent turn for U001
    chat_store.save_turn(
        "U001", message="old msg", label="old msg", reply="old reply", tools=[],
        created_at=now - 31 * 86_400,
    )
    chat_store.save_turn(
        "U001", message="biryani", label="biryani", reply="Here are biryani picks.",
        tools=[{"name": "search_restaurants", "args": {"cuisine": "Biryani"}}],
        created_at=now,
    )
    # Save a turn for U002 (Priya)
    chat_store.save_turn("U002", message="dosa", label="dosa", reply="South Indian picks.", tools=[], created_at=now)

    # Demo sees only their own recent turn (31-day-old pruned, Priya isolated)
    res = cart.get("/chat/history")
    assert res.status_code == 200
    turns = res.json()["turns"]
    assert len(turns) == 1
    assert turns[0]["message"] == "biryani"
    assert turns[0]["tools"][0]["name"] == "search_restaurants"

    # Clear removes only Demo's history
    assert cart.delete("/chat/history").status_code == 200
    assert cart.get("/chat/history").json()["turns"] == []
    assert len(chat_store.list_turns("U002")) == 1
