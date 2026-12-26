import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    path = str(tmp_path / "test.db")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("TWIGGY_DB", path)
    from api.app import app
    from db import connection as db_conn, store
    from services.auth_service import login_limit

    login_limit.cache_clear()

    monkeypatch.setattr(db_conn, "DATABASE_URL", None)
    monkeypatch.setattr(db_conn, "DB_PATH", path)
    monkeypatch.setattr(store, "STATE", store.load())
    return TestClient(app)


@pytest.fixture
def cart(client, monkeypatch):
    """A signed-in demo client with a small, predictable menu."""
    from services import catalog_service

    dishes = [
        {"id": id, "restaurant_id": restaurant, "name": id, "price": price, "veg_type": "veg"}
        for id, restaurant, price in [("D0001", "R001", 150), ("D0002", "R001", 149), ("D0003", "R002", 499)]
    ]
    monkeypatch.setattr(catalog_service, "DISH_BY_ID", {dish["id"]: dish for dish in dishes})
    login = client.post("/auth/login", json={"email": "demo@twiggy.in", "password": "demo1234"})
    assert login.status_code == 200
    client.headers["Authorization"] = f"Bearer {login.json()['token']}"
    return client
