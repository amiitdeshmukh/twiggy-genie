from concurrent.futures import ThreadPoolExecutor
from importlib import reload
from sqlite3 import IntegrityError

import pytest

from tests.api.helpers import add, checkout, coupon


def test_order_flow(cart):
    from db import store

    assert add(cart).status_code == 200
    discounted = coupon(cart, "TWIGGY50").json()
    response = checkout(cart)
    assert response.status_code == 201
    order = response.json()
    path = f"/orders/{order['id']}"
    assert order["id"].startswith("ORD")
    assert order["user_id"] == "U001"
    assert order["address"] == cart.get("/addresses").json()["addresses"][0]
    assert {key: order[key] for key in discounted} == discounted
    assert order["status"] == "PLACED"
    assert order["eta_mins"] == cart.get("/restaurants/R001").json()["delivery_mins"]
    reload(store)
    assert cart.get(path).json() == order
    assert cart.get("/orders").json() == {"orders": [order]}
    assert cart.get(f"{path}/track").json() == {
        "order_id": order["id"], "status": "PLACED", "eta_mins": order["eta_mins"],
        "placed_at": order["placed_at"], "timeline": [{"status": "PLACED", "at": order["placed_at"]}],
    }
    assert cart.get("/cart").json()["items"] == []
    assert cart.get("/cart").json()["coupon"] is None
    assert add(cart).status_code == 200
    assert coupon(cart, "TWIGGY50").status_code == 409
    second = checkout(cart)
    assert second.status_code == 201
    assert cart.get("/orders").json() == {"orders": [second.json(), order]}


def test_order_rejects_empty_cart_and_other_address(cart):
    assert checkout(cart).status_code == 422
    original = add(cart).json()
    assert checkout(cart, "A003").status_code == 404
    assert cart.get("/cart").json() == original
    assert cart.get("/orders").json() == {"orders": []}


def test_order_access_is_user_scoped(cart):
    add(cart)
    order = checkout(cart).json()
    path = f"/orders/{order['id']}"
    login = cart.post("/auth/login", json={"email": "priya@twiggy.in", "password": "priya1234"})
    cart.headers["Authorization"] = f"Bearer {login.json()['token']}"
    assert cart.get("/orders").json() == {"orders": []}
    assert cart.get(path).status_code == 404
    assert cart.get(f"{path}/track").status_code == 404
    del cart.headers["Authorization"]
    assert checkout(cart).status_code == 401
    for route in ("/orders", path, f"{path}/track"):
        assert cart.get(route).status_code == 401


def test_tracking_boundaries(cart, monkeypatch):
    from services import order_service

    monkeypatch.setattr(order_service, "time", lambda: 1000)
    add(cart)
    order = checkout(cart).json()
    path = f"/orders/{order['id']}/track"
    timeline = []
    for offset, status in [(0, "PLACED"), (30, "CONFIRMED"), (90, "PREPARING"),
                           (240, "OUT_FOR_DELIVERY"), (480, "DELIVERED")]:
        if timeline:
            monkeypatch.setattr(order_service, "time", lambda: 1000 + offset - 1)
            assert cart.get(path).json()["timeline"] == timeline
        timeline.append({"status": status, "at": 1000 + offset})
        monkeypatch.setattr(order_service, "time", lambda: 1000 + offset)
        tracking = cart.get(path).json()
        assert tracking["timeline"] == timeline
        assert tracking["status"] == status
        assert tracking["eta_mins"] == (0 if offset == 480 else order["eta_mins"] - offset // 60)


def test_parallel_checkout_places_one_order(cart):
    add(cart)
    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(lambda _: checkout(cart).status_code, range(2)))
    assert sorted(statuses) == [201, 422]
    assert len(cart.get("/orders").json()["orders"]) == 1


def test_failed_checkout_preserves_cart_and_coupon(cart, monkeypatch):
    from db import connection as db_conn, store
    from services import catalog_service

    add(cart)
    original = coupon(cart, "TWIGGY50").json()
    with monkeypatch.context() as patch:
        patch.setitem(catalog_service.RESTAURANTS["R001"], "is_open", False)
        assert checkout(cart).json()["error"]["code"] == "restaurant_closed"
        assert cart.get("/cart").json() == original
    with db_conn.connection() as db:
        db.execute("CREATE TRIGGER block_checkout BEFORE UPDATE ON kv BEGIN SELECT raise(ABORT, 'blocked'); END")

    with pytest.raises(IntegrityError):
        checkout(cart)
    assert cart.get("/cart").json() == original
    reload(store)
    assert cart.get("/orders").json() == {"orders": []}
    assert cart.get("/cart").json() == original
    assert store.STATE["used_coupons"] == {}
