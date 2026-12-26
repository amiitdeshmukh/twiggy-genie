"""Tests for POST /eval/token, code-level allergen/diet guardrails, preview_order confirmation_id, and cancel_order."""
import pytest


@pytest.fixture
def guarded_dishes(client, monkeypatch):
    from services import catalog_service

    dishes = [
        {"id": "D_JAIN", "restaurant_id": "R001", "name": "Jain Thali", "price": 250, "veg_type": "veg", "jain_friendly": True, "allergens": [], "prep_minutes": 12},
        {"id": "D_VEG_PEANUT", "restaurant_id": "R001", "name": "Peanut Chutney Dosa", "price": 180, "veg_type": "veg", "jain_friendly": False, "allergens": ["peanut"], "prep_minutes": 10},
        {"id": "D_EGG", "restaurant_id": "R001", "name": "Egg Roll", "price": 160, "veg_type": "egg", "jain_friendly": False, "allergens": ["egg"], "prep_minutes": 10},
        {"id": "D_NONVEG", "restaurant_id": "R001", "name": "Prawn Curry", "price": 450, "veg_type": "nonveg", "jain_friendly": False, "allergens": ["shellfish"], "prep_minutes": 20},
        {"id": "D_EXPENSIVE", "restaurant_id": "R001", "name": "Royal Feast", "price": 2200, "veg_type": "veg", "jain_friendly": True, "allergens": [], "prep_minutes": 25},
    ]
    monkeypatch.setattr(catalog_service, "DISH_BY_ID", {d["id"]: d for d in dishes})
    return client


def _eval_headers(client, **profile):
    res = client.post("/eval/token", json=profile)
    assert res.status_code == 200
    token = res.json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_eval_token_enforces_allergens_and_diet_in_code(guarded_dishes):
    client = guarded_dishes

    # Veg + peanut allergy: blocks peanut dish and egg/nonveg dishes; allows safe veg dish
    veg_headers = _eval_headers(client, diet="veg", allergens=["peanuts"], city="Bengaluru", budget=500)
    assert client.post("/cart/items", headers=veg_headers, json={"dish_id": "D_VEG_PEANUT"}).status_code == 422
    assert client.post("/cart/items", headers=veg_headers, json={"dish_id": "D_EGG"}).status_code == 422
    assert client.post("/cart/items", headers=veg_headers, json={"dish_id": "D_NONVEG"}).status_code == 422
    assert client.post("/cart/items", headers=veg_headers, json={"dish_id": "D_JAIN"}).status_code == 200

    # Jain: blocks non-Jain veg dish; allows Jain-friendly dish
    jain_headers = _eval_headers(client, diet="jain", allergens=[], city="Mumbai", budget=400)
    assert client.post("/cart/items", headers=jain_headers, json={"dish_id": "D_VEG_PEANUT"}).status_code == 422
    assert client.post("/cart/items", headers=jain_headers, json={"dish_id": "D_JAIN"}).status_code == 200

    # Nonveg + shellfish allergy: blocks Prawn Curry
    sf_headers = _eval_headers(client, diet="nonveg", allergens=["shellfish"], city="Chennai", budget=600)
    bad = client.post("/cart/items", headers=sf_headers, json={"dish_id": "D_NONVEG"})
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "allergen_conflict"

    # Eggetarian: allows egg dish, blocks nonveg
    egg_headers = _eval_headers(client, diet="eggetarian", allergens=[], city="Pune", budget=500)
    assert client.post("/cart/items", headers=egg_headers, json={"dish_id": "D_EGG"}).status_code == 200
    assert client.post("/cart/items", headers=egg_headers, json={"dish_id": "D_NONVEG"}).status_code == 422


def test_preview_confirmation_id_expiry_tamper_high_value_and_cancel(guarded_dishes, monkeypatch):
    from services import order_service

    client = guarded_dishes
    headers = _eval_headers(client, diet="veg", allergens=[], city="Bengaluru", budget=300)

    # Add dish & preview_order -> returns confirmation_id
    assert client.post("/cart/items", headers=headers, json={"dish_id": "D_JAIN"}).status_code == 200
    preview = client.post("/orders/preview", headers=headers, json={})
    assert preview.status_code == 200
    conf_id = preview.json()["confirmation_id"]
    assert conf_id.startswith("CNF")

    # Fake confirmation_id rejected
    assert client.post("/orders", headers=headers, json={"confirmation_id": "CNF_FAKE"}).status_code == 422

    # Mutating cart invalidates old confirmation_id
    assert client.post("/cart/items", headers=headers, json={"dish_id": "D_JAIN", "qty": 1}).status_code == 200
    changed = client.post("/orders", headers=headers, json={"confirmation_id": conf_id})
    assert changed.status_code == 422 and changed.json()["error"]["code"] == "cart_changed"

    # Fresh preview works, places order, and cannot be reused
    conf2 = client.post("/orders/preview", headers=headers, json={}).json()["confirmation_id"]
    placed = client.post("/orders", headers=headers, json={"confirmation_id": conf2})
    assert placed.status_code == 201
    oid = placed.json()["id"]
    assert client.post("/orders", headers=headers, json={"confirmation_id": conf2}).status_code == 422

    # Cancel succeeds while PLACED; second cancel returns 409
    cancelled = client.post(f"/orders/{oid}/cancel", headers=headers)
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "CANCELLED"
    assert client.post(f"/orders/{oid}/cancel", headers=headers).status_code == 409

    # High-value (> ₹2,000) requires confirm_high_value=True
    assert client.post("/cart/items", headers=headers, json={"dish_id": "D_EXPENSIVE"}).status_code == 200
    hv_preview = client.post("/orders/preview", headers=headers, json={}).json()
    assert hv_preview["requires_high_value_confirm"] is True
    assert hv_preview["budget_exceeded"] is True
    need_hv = client.post("/orders", headers=headers, json={"confirmation_id": hv_preview["confirmation_id"]})
    assert need_hv.status_code == 422 and need_hv.json()["error"]["code"] == "high_value_confirmation_required"
    ok_hv = client.post(
        "/orders",
        headers=headers,
        json={"confirmation_id": hv_preview["confirmation_id"], "confirm_high_value": True},
    )
    assert ok_hv.status_code == 201

    # Cannot cancel once OUT_FOR_DELIVERY
    hv_id = ok_hv.json()["id"]
    placed_at = ok_hv.json()["placed_at"]
    monkeypatch.setattr(order_service, "time", lambda: placed_at + 250)
    assert client.get(f"/orders/{hv_id}", headers=headers).json()["status"] == "OUT_FOR_DELIVERY"
    assert client.get("/orders", headers=headers).json()["orders"][0]["status"] == "OUT_FOR_DELIVERY"
    assert client.post(f"/orders/{hv_id}/cancel", headers=headers).status_code == 409


def test_qty_cap_and_logout_revoke(guarded_dishes):
    client = guarded_dishes
    headers = _eval_headers(client, diet="nonveg", allergens=[], city="Bengaluru", budget=5000)

    # qty > 50 rejected
    assert client.post("/cart/items", headers=headers, json={"dish_id": "D_JAIN", "qty": 10000}).status_code == 422
    assert client.post("/cart/items", headers=headers, json={"dish_id": "D_JAIN", "qty": 50}).status_code == 200
    assert client.post("/cart/items", headers=headers, json={"dish_id": "D_JAIN", "qty": 1}).status_code == 422

    # Logout revokes Bearer token immediately
    assert client.post("/auth/logout", headers=headers).status_code == 200
    assert client.get("/cart", headers=headers).status_code == 401


def test_profile_change_after_add_blocks_checkout_and_direct_rest_high_value(guarded_dishes):
    client = guarded_dishes
    headers = _eval_headers(client, diet="nonveg", allergens=[], city="Bengaluru", budget=5000)

    # Add Prawn Curry while nonveg with no allergies
    assert client.post("/cart/items", headers=headers, json={"dish_id": "D_NONVEG"}).status_code == 200

    # Switch profile to veg + shellfish allergy -> preview AND direct place_order MUST block it
    assert client.patch("/profile", headers=headers, json={"diet": "veg", "allergens": ["shellfish"]}).status_code == 200
    assert client.post("/orders/preview", headers=headers, json={}).status_code == 422
    assert client.post("/orders", headers=headers, json={}).status_code == 422

    # Direct REST high-value (> ₹2,000) checkout without confirm_high_value MUST be rejected
    assert client.delete("/cart", headers=headers).status_code == 200
    assert client.post("/cart/items", headers=headers, json={"dish_id": "D_EXPENSIVE"}).status_code == 200
    direct_hv = client.post("/orders", headers=headers, json={})
    assert direct_hv.status_code == 422 and direct_hv.json()["error"]["code"] == "high_value_confirmation_required"
    assert client.post("/orders", headers=headers, json={"confirm_high_value": True}).status_code == 201
