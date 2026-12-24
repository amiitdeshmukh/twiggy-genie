from concurrent.futures import ThreadPoolExecutor
from importlib import reload

import pytest


@pytest.fixture
def cart(client, monkeypatch):
    from app import main

    dishes = [
        {"id": id, "restaurant_id": restaurant, "name": id, "price": price, "veg_type": "veg"}
        for id, restaurant, price in [("D0001", "R001", 150), ("D0002", "R001", 149), ("D0003", "R002", 499)]
    ]
    monkeypatch.setattr(main, "DISH_BY_ID", {dish["id"]: dish for dish in dishes})
    login = client.post("/auth/login", json={"email": "demo@twiggy.in", "password": "demo1234"})
    assert login.status_code == 200
    client.headers["Authorization"] = f"Bearer {login.json()['token']}"
    return client


def add(cart, dish_id="D0001", **fields):
    return cart.post("/cart/items", json={"dish_id": dish_id, **fields})


def coupon(cart, code):
    return cart.post("/cart/coupon", json={"code": code})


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
    from app import store

    original = add(cart).json()
    store.save("used_coupons", "U001", ["TWIGGY50"])
    assert coupon(cart, "TWIGGY50").status_code == 409
    assert cart.get("/cart").json() == original


def test_cart_and_token_survive_store_reload(cart):
    from app import store

    add(cart, qty=2)
    expected = coupon(cart, "FIRSTORDER").json()
    reload(store)
    assert cart.get("/cart").json() == expected
    cart.delete("/cart")
    reload(store)
    assert cart.get("/cart").json()["items"] == []


def test_parallel_adds_keep_all_quantities(cart):
    with ThreadPoolExecutor(max_workers=4) as pool:
        assert all(response.status_code == 200 for response in pool.map(lambda _: add(cart), range(8)))
    assert cart.get("/cart").json()["items"][0]["qty"] == 8
