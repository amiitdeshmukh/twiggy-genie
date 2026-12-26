from importlib import reload

from tests.api.helpers import add, coupon


def test_cart_and_token_survive_store_reload(cart):
    from db import store

    add(cart, qty=2)
    expected = coupon(cart, "FIRSTORDER").json()
    reload(store)
    assert cart.get("/cart").json() == expected
    cart.delete("/cart")
    reload(store)
    assert cart.get("/cart").json()["items"] == []


def test_postgres_reuse_idle_disconnect_and_failed_write(client, monkeypatch):
    from unittest.mock import Mock

    import psycopg
    import pytest
    from db import connection as db_conn, store

    first, second = Mock(closed=False), Mock(closed=False)
    connect = Mock(side_effect=[first, second])
    monkeypatch.setattr(db_conn, "DATABASE_URL", "test")
    monkeypatch.setattr(db_conn, "_connection", None)
    monkeypatch.setattr(db_conn, "_last_use", 0)
    monkeypatch.setattr(psycopg, "connect", connect)
    store.persist(store.STATE)
    store.persist(store.STATE)
    assert connect.call_count == 1
    monkeypatch.setattr(db_conn, "_last_use", db_conn.monotonic() - 31)
    first.execute.side_effect = psycopg.OperationalError("idle")
    store.persist(store.STATE)
    first.close.assert_called_once()
    assert connect.call_count == 2
    previous = store.STATE
    second.execute.side_effect = psycopg.OperationalError("lost connection")
    with pytest.raises(psycopg.OperationalError):
        store.persist({**previous, "orders": {"failed": {}}})
    assert store.STATE is previous
    assert second.execute.call_count == 2
    second.close.assert_called_once()
    assert db_conn._connection is None
