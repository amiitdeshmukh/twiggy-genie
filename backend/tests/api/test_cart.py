from concurrent.futures import ThreadPoolExecutor
from importlib import reload
from sqlite3 import IntegrityError

import pytest

from tests.api.helpers import add, checkout, coupon


def test_add_update_remove_clear(cart):
    empty = {
        "restaurant_id": None, "restaurant_name": None, "items": [], "coupon": None,
        "totals": dict.fromkeys(("subtotal", "discount", "delivery_fee", "gst", "total"), 0),
    }
    assert cart.get("/cart").json() == empty
    result = add(cart).json()
    assert result["restaurant_id"] == "R001"
    assert result["restaurant_name"] == cart.get("/restaurants/R001").json()["name"]
    assert result["items"] == [{
        "id": "D0001", "dish_id": "D0001", "name": "D0001", "price": 150,
        "qty": 1, "line_total": 150, "veg_type": "veg",
    }]
    assert add(cart, qty=2).json()["items"][0]["qty"] == 3
    path = "/cart/items/D0001"
    assert cart.patch(path, json={"qty": 2}).json()["items"][0]["line_total"] == 300
    assert cart.patch(path, json={"qty": 0}).json() == empty
    add(cart)
    assert cart.delete(path).json() == empty
    assert add(cart, "D0003").json()["totals"]["delivery_fee"] == 0
    assert cart.delete("/cart").json() == empty


def test_cart_conflict_and_invalid_items(cart):
    original = add(cart).json()
    conflict = add(cart, "D0003")
    assert conflict.status_code == 409
    assert conflict.json()["error"]["code"] == "different_restaurant"
    assert add(cart, "unknown").status_code == 404
    assert cart.delete("/cart/items/unknown").status_code == 404
    for qty in (0, -1, 1.5, True):
        assert add(cart, qty=qty).status_code == 422
    assert cart.patch("/cart/items/D0001", json={"qty": -1}).status_code == 422
    assert cart.get("/cart").json() == original


def test_cart_requires_authentication(client):
    responses = [
        client.get("/cart"), add(client), client.patch("/cart/items/D0001", json={"qty": 1}),
        client.delete("/cart/items/D0001"), client.delete("/cart"), coupon(client, "TWIGGY50"),
    ]
    assert all(response.status_code == 401 for response in responses)


def test_cart_is_user_scoped(cart):
    original = add(cart).json()
    login = cart.post("/auth/login", json={"email": "priya@twiggy.in", "password": "priya1234"})
    other = {"Authorization": f"Bearer {login.json()['token']}"}
    assert cart.get("/cart", headers=other).json()["items"] == []
    assert cart.delete("/cart/items/D0001", headers=other).status_code == 404
    assert cart.get("/cart").json() == original


@pytest.mark.parametrize(("code", "qty", "discount", "fee", "gst", "total"), [
    ("TWIGGY50", 1, 75, 40, 3.75, 118.75),
    ("TWIGGY50", 2, 100, 40, 10, 250),
    ("FREEDEL", 1, 0, 0, 7.50, 157.50),
    ("FIRSTORDER", 2, 75, 40, 11.25, 276.25),
])
def test_coupon_totals(cart, code, qty, discount, fee, gst, total):
    assert add(cart, qty=qty).status_code == 200
    expected = {"subtotal": 150 * qty, "discount": discount, "delivery_fee": fee, "gst": gst, "total": total}
    for _ in range(2):
        response = coupon(cart, code)
        assert response.status_code == 200
        assert response.json()["coupon"] == code
        assert response.json()["totals"] == expected


def test_coupon_eligibility(cart):
    assert coupon(cart, "FREEDEL").status_code == 422
    add(cart)
    add(cart, "D0002")
    for code in ("FIRSTORDER", "unknown"):
        response = coupon(cart, code)
        assert response.status_code == 422
        assert response.json()["error"]["message"]
    add(cart)
    assert coupon(cart, "FIRSTORDER").status_code == 200
    assert cart.patch("/cart/items/D0001", json={"qty": 1}).json()["coupon"] is None


def test_used_coupon(cart):
    from db import store

    original = add(cart).json()
    store.save("used_coupons", "U001", ["TWIGGY50"])
    assert coupon(cart, "TWIGGY50").status_code == 409
    assert cart.get("/cart").json() == original


def test_parallel_adds_keep_all_quantities(cart):
    with ThreadPoolExecutor(max_workers=4) as pool:
        assert all(response.status_code == 200 for response in pool.map(lambda _: add(cart), range(8)))
    assert cart.get("/cart").json()["items"][0]["qty"] == 8


def test_parallel_add_retries_survive_restart_and_checkout(cart):
    from db import store

    key = "83f96385-5dad-4fec-b142-81326895e840"
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(lambda _: add(cart, idempotency_key=key), range(8)))
    assert all(r.status_code == 200 and r.json()["items"][0]["qty"] == 1 for r in responses)
    updated = add(cart, idempotency_key="1234-0-9876-4321").json()
    assert updated["items"][0]["qty"] == 2
    reload(store)
    assert add(cart, idempotency_key=key).json() == updated
    assert checkout(cart).status_code == 201
    assert add(cart, idempotency_key=key).json()["items"] == []


def test_add_key_window_across_upgrade_and_restart(cart, monkeypatch):
    from db import store
    from services import cart_service

    start = cart_service.time()
    old = store.STATE.copy()
    old.pop("add_key_ttl")
    old["add_keys"] = {"U001": {"prior": start + 86400, "older": start - 301 + 86400}}
    store.persist(old)
    reload(store)
    assert add(cart, idempotency_key="prior").json()["items"] == []
    assert add(cart, idempotency_key="older").json()["items"][0]["qty"] == 1
    assert add(cart, idempotency_key="new").json()["items"][0]["qty"] == 2
    reload(store)
    monkeypatch.setattr(cart_service, "time", lambda: start + 299)
    assert add(cart, idempotency_key="new").json()["items"][0]["qty"] == 2
    monkeypatch.setattr(cart_service, "time", lambda: start + 301)
    assert add(cart, idempotency_key="new").json()["items"][0]["qty"] == 3


def test_add_keys_are_user_scoped(cart):
    assert add(cart, idempotency_key="shared").status_code == 200
    login = cart.post("/auth/login", json={"email": "priya@twiggy.in", "password": "priya1234"})
    other = {"Authorization": f"Bearer {login.json()['token']}"}
    response = cart.post("/cart/items", headers=other,
                         json={"dish_id": "D0003", "idempotency_key": "shared"})
    assert response.json()["items"][0]["id"] == "D0003"
    assert add(cart, idempotency_key="shared").json()["items"][0]["id"] == "D0001"


def test_only_successful_add_consumes_key(cart, monkeypatch):
    from db import connection as db_conn, store

    for key in ("", "x" * 65, "bad key"):
        assert add(cart, idempotency_key=key).status_code == 422
    assert add(cart, "unknown", idempotency_key="retry").status_code == 404
    with db_conn.connection() as db:
        db.execute("CREATE TRIGGER fail_add BEFORE UPDATE ON kv BEGIN SELECT raise(ABORT, 'blocked'); END")
    with pytest.raises(IntegrityError):
        add(cart, idempotency_key="retry")
    with db_conn.connection() as db:
        db.execute("DROP TRIGGER fail_add")
    reload(store)
    assert cart.get("/cart").json()["items"] == []
    assert add(cart, idempotency_key="retry").json()["items"][0]["qty"] == 1
    monkeypatch.setitem(store.STATE["add_keys"]["U001"], "retry", 0)
    assert add(cart, idempotency_key="retry").json()["items"][0]["qty"] == 2
