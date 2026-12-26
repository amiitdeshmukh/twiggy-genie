import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    path = str(tmp_path / "test.db")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("TWIGGY_DB", path)
    from app import store
    from app.main import app, login_limit

    login_limit.cache_clear()

    monkeypatch.setattr(store, "DATABASE_URL", None)
    monkeypatch.setattr(store, "DB_PATH", path)
    monkeypatch.setattr(store, "STATE", store.load())
    return TestClient(app)
