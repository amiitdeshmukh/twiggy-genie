def test_login(client):
    response = client.post("/auth/login", json={"email": "demo@twiggy.in", "password": "demo1234"})
    assert response.status_code == 200
    data = response.json()
    assert set(data) == {"token", "user"}
    assert len(bytes.fromhex(data["token"])) == 32
    assert data["user"] == {"id": "U001", "name": "Amit Demo", "email": "demo@twiggy.in"}


def test_login_bad_credentials(client):
    for email, password in (("demo@twiggy.in", "wrong"), ("unknown@twiggy.in", "demo1234")):
        response = client.post("/auth/login", json={"email": email, "password": password})
        assert response.status_code == 401
        assert response.json() == {"error": {"code": "unauthorized", "message": "Invalid email or password"}}


def test_addresses_require_bearer_token(client):
    for headers in ({}, {"Authorization": "Basic invalid"}, {"Authorization": "Bearer invalid"}):
        response = client.get("/addresses", headers=headers)
        assert response.status_code == 401
        assert response.json() == {"error": {"code": "unauthorized", "message": "Valid Bearer token required"}}


def test_addresses_only_show_authenticated_users_addresses(client):
    for email, password, expected_ids in (
        ("demo@twiggy.in", "demo1234", ["A001", "A002"]),
        ("priya@twiggy.in", "priya1234", ["A003", "A004"]),
    ):
        login = client.post("/auth/login", json={"email": email, "password": password})
        assert login.status_code == 200
        response = client.get("/addresses", headers={"Authorization": f"Bearer {login.json()['token']}"})
        assert response.status_code == 200
        addresses = response.json()["addresses"]
        assert [address["id"] for address in addresses] == expected_ids
        assert all(set(address) == {"id", "label", "line", "city", "pincode"} for address in addresses)


def test_auth_expiry_and_pruning(client, monkeypatch):
    from db import store
    from services import auth_service

    credentials = {"email": "demo@twiggy.in", "password": "demo1234"}
    store.STATE["tokens"]["legacy"] = "U001"
    client.headers["Authorization"] = "Bearer legacy"
    assert client.get("/cart").status_code == 401
    monkeypatch.setattr(auth_service, "time", lambda: 100)
    tokens = [client.post("/auth/login", json=credentials).json()["token"] for _ in range(11)]
    assert len(store.STATE["tokens"]) == 10
    client.headers["Authorization"] = f"Bearer {tokens[0]}"
    assert client.get("/cart").status_code == 401
    client.headers["Authorization"] = f"Bearer {tokens[-1]}"
    assert client.get("/cart").status_code == 200
    monkeypatch.setattr(auth_service, "time", lambda: 86500)
    assert client.get("/cart").status_code == 401
    assert client.post("/auth/login", json=credentials).status_code == 200
    assert len(store.load()["tokens"]) == 1


def test_login_limits(client):
    from core.config import LOGIN_RATE_LIMIT_PER_MIN

    credentials = {"email": "DEMO@twiggy.in", "password": "wrong"}
    for _ in range(LOGIN_RATE_LIMIT_PER_MIN):
        assert client.post("/auth/login", json=credentials).status_code == 401
    forwarded = {"X-Forwarded-For": "192.0.2.7", "X-Real-IP": "192.0.2.8"}
    credentials["email"] = " demo@twiggy.in "
    assert client.post("/auth/login", json=credentials, headers=forwarded).status_code == 429
    credentials["email"] = "priya@twiggy.in"
    assert client.post("/auth/login", json=credentials).status_code == 401


def test_signup_hashes_password_and_creates_address(client):
    from db import store

    payload = {
        "name": "Amit Pune",
        "email": "AMIT@Example.com",
        "password": "my-secret-password",
        "city": "Pune",
        "address_line": "Flat 1, Block D, Suvarna Yug Society, Aundh",
        "pincode": "411007",
    }
    res = client.post("/auth/signup", json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["user"]["email"] == "amit@example.com"
    assert data["user"]["name"] == "Amit Pune"

    # Password stored as salted scrypt hash, never plaintext
    saved = store.STATE["users"][data["user"]["id"]]
    assert saved["password_hash"].startswith("scrypt$")
    assert "my-secret-password" not in str(saved)

    # Duplicate email rejected
    assert client.post("/auth/signup", json=payload).status_code == 409

    # Login with new credentials works and returns saved Pune address
    login = client.post("/auth/login", json={"email": "amit@example.com", "password": "my-secret-password"})
    assert login.status_code == 200
    addrs = client.get("/addresses", headers={"Authorization": f"Bearer {login.json()['token']}"}).json()["addresses"]
    assert len(addrs) == 1
    assert addrs[0]["city"] == "Pune" and addrs[0]["pincode"] == "411007"
