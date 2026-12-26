"""Tests for shareable group orders and SSE order tracking stream."""


def test_group_order_create_guest_add_and_host_merge(cart):
    # Host creates a shareable group order for R001
    created = cart.post("/group-orders", json={"restaurant_id": "R001"})
    assert created.status_code == 201
    code = created.json()["code"]
    assert code.startswith("GRP")

    # Guest adds a dish WITHOUT auth using the shared code
    guest_add = cart.post(
        f"/group-orders/{code}/items",
        headers={"Authorization": ""},
        json={"guest": "Rahul", "dish_id": "D0001", "qty": 2},
    )
    assert guest_add.status_code == 200
    assert guest_add.json()["items"][0]["guest"] == "Rahul"
    assert guest_add.json()["total"] == 300.0

    # Host merges group items into their real cart
    merged = cart.post(f"/group-orders/{code}/merge")
    assert merged.status_code == 200
    assert merged.json()["items"][0]["qty"] == 2

    # Further guest adds rejected once merged
    after = cart.post(f"/group-orders/{code}/items", json={"guest": "Neha", "dish_id": "D0002", "qty": 1})
    assert after.status_code == 422


def test_sse_order_tracking_stream_emits_initial_stage(cart, monkeypatch):
    from services import order_service

    assert cart.post("/cart/items", json={"dish_id": "D0001", "qty": 1}).status_code == 200
    order = cart.post("/orders", json={"address_id": "A001"}).json()
    # Jump to DELIVERED so the SSE stream emits one event and closes immediately.
    monkeypatch.setattr(order_service, "time", lambda: order["placed_at"] + 500)
    res = cart.get(f"/orders/{order['id']}/stream")
    assert res.status_code == 200
    assert "text/event-stream" in res.headers["content-type"]
    assert '"status": "DELIVERED"' in res.text
