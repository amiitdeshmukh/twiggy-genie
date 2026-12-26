"""End-to-end OAuth 2.1 flow tests against the combined Twiggy server."""
import base64
import hashlib
import re
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient


def _pkce_pair() -> tuple[str, str]:
    verifier = "twiggy-verifier-0123456789abcdefghijklmnopqrstuvwxyz"
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge


@pytest.fixture
def oauth_client(tmp_path, monkeypatch):
    path = str(tmp_path / "oauth.db")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv("TWIGGY_DB", path)
    monkeypatch.setenv("PUBLIC_BASE_URL", "http://127.0.0.1:8000")

    from db import connection as db_conn, store
    from mcp_server import server as mcp_mod
    from services.auth_service import login_limit
    from services.oauth_service import oauth_provider

    login_limit.cache_clear()
    oauth_provider._pending.clear()
    oauth_provider._codes.clear()
    monkeypatch.setattr(db_conn, "DATABASE_URL", None)
    monkeypatch.setattr(db_conn, "DB_PATH", path)
    monkeypatch.setattr(store, "STATE", store.load())
    monkeypatch.setattr(mcp_mod.mcp, "_session_manager", None)

    import server as combined

    app = combined.create_app()
    with TestClient(app, base_url="http://127.0.0.1:8000") as client:
        yield client, store


def test_discovery_and_www_authenticate_challenge(oauth_client):
    client, _ = oauth_client

    # Unauthenticated /mcp must return 401 with WWW-Authenticate resource_metadata
    res = client.post(
        "/mcp",
        headers={"Accept": "application/json, text/event-stream"},
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
    )
    assert res.status_code == 401
    www_auth = res.headers.get("www-authenticate", "")
    assert "Bearer" in www_auth
    assert "resource_metadata=" in www_auth

    # Both root and /mcp protected-resource metadata advertise exact MCP URL
    for path in ("/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"):
        meta = client.get(path)
        assert meta.status_code == 200
        body = meta.json()
        assert body["resource"] == "http://127.0.0.1:8000/mcp"
        assert [s.rstrip("/") for s in body["authorization_servers"]] == ["http://127.0.0.1:8000"]

    # Authorization server metadata advertises DCR, PKCE S256, and revocation
    as_meta = client.get("/.well-known/oauth-authorization-server")
    assert as_meta.status_code == 200
    body = as_meta.json()
    assert body["issuer"].rstrip("/") == "http://127.0.0.1:8000"
    assert body["authorization_endpoint"] == "http://127.0.0.1:8000/authorize"
    assert body["token_endpoint"] == "http://127.0.0.1:8000/token"
    assert body["registration_endpoint"] == "http://127.0.0.1:8000/register"
    assert body["revocation_endpoint"] == "http://127.0.0.1:8000/revoke"
    assert "S256" in body["code_challenge_methods_supported"]


def test_dynamic_client_registration_allows_known_callbacks_and_blocks_http(oauth_client):
    client, _ = oauth_client
    for uri in (
        "https://claude.ai/api/mcp/auth_callback",
        "https://chatgpt.com/connector_platform_oauth_redirect",
        "https://www.cursor.com/agents/mcp/oauth/callback",
        "http://localhost:8787/callback",
    ):
        reg = client.post("/register", json={
            "client_name": "Test Client",
            "redirect_uris": [uri],
            "token_endpoint_auth_method": "none",
        })
        assert reg.status_code == 201, uri
        assert reg.json()["client_id"]

    bad = client.post("/register", json={
        "client_name": "Insecure",
        "redirect_uris": ["http://evil.example/callback"],
        "token_endpoint_auth_method": "none",
    })
    assert bad.status_code == 400


def test_full_pkce_flow_refresh_bearer_fallback_and_revoke(oauth_client):
    client, store = oauth_client
    callback = "https://claude.ai/api/mcp/auth_callback"

    reg = client.post("/register", json={
        "client_name": "Claude",
        "redirect_uris": [callback],
        "token_endpoint_auth_method": "none",
    }).json()
    client_id = reg["client_id"]
    verifier, challenge = _pkce_pair()

    # 1. Start /authorize -> redirects to /oauth/consent
    auth_res = client.get(
        "/authorize",
        params={
            "client_id": client_id,
            "redirect_uri": callback,
            "response_type": "code",
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "state": "xyz123",
            "scope": "twiggy:order",
        },
        follow_redirects=False,
    )
    assert auth_res.status_code == 302
    consent_url = auth_res.headers["location"]
    assert "/oauth/consent?req=" in consent_url

    # 2. Load consent HTML and extract req + csrf
    page = client.get(consent_url)
    assert page.status_code == 200
    assert "Connect Claude" in page.text
    req_id = re.search(r'name="req" value="([^"]+)"', page.text).group(1)
    csrf = re.search(r'name="csrf" value="([^"]+)"', page.text).group(1)

    # Bad password stays on consent page with 400
    bad_login = client.post("/oauth/consent", data={
        "req": req_id, "csrf": csrf, "decision": "approve",
        "email": "demo@twiggy.in", "password": "wrong",
    }, follow_redirects=False)
    assert bad_login.status_code == 400
    assert "Invalid email or password" in bad_login.text

    # Valid Approve redirects to callback with code + state
    approved = client.post("/oauth/consent", data={
        "req": req_id, "csrf": csrf, "decision": "approve",
        "email": "demo@twiggy.in", "password": "demo1234",
    }, follow_redirects=False)
    assert approved.status_code == 302
    redirected = urlparse(approved.headers["location"])
    assert f"{redirected.scheme}://{redirected.netloc}{redirected.path}" == callback
    params = parse_qs(redirected.query)
    assert params["state"] == ["xyz123"]
    code = params["code"][0]

    # 3. Wrong PKCE verifier rejected
    wrong_pkce = client.post("/token", data={
        "grant_type": "authorization_code",
        "client_id": client_id,
        "code": code,
        "redirect_uri": callback,
        "code_verifier": "wrong-verifier-0123456789abcdefghijklmnopqrstuvwxyz",
    })
    assert wrong_pkce.status_code == 400

    # Valid PKCE verifier returns access + refresh tokens, stored hashed only
    tok_res = client.post("/token", data={
        "grant_type": "authorization_code",
        "client_id": client_id,
        "code": code,
        "redirect_uri": callback,
        "code_verifier": verifier,
    })
    assert tok_res.status_code == 200
    tokens = tok_res.json()
    access_token = tokens["access_token"]
    refresh_token = tokens["refresh_token"]
    assert access_token not in store.STATE["tokens"]
    assert refresh_token not in store.STATE["oauth_refresh_tokens"]

    # 4. OAuth access token works on /mcp AND /api/cart
    mcp_headers = {"Authorization": f"Bearer {access_token}", "Accept": "application/json, text/event-stream"}
    mcp_res = client.post("/mcp", headers=mcp_headers, json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"})
    assert mcp_res.status_code == 200
    assert len(mcp_res.json()["result"]["tools"]) == 10
    assert client.get("/api/cart", headers={"Authorization": f"Bearer {access_token}"}).status_code == 200

    # 5. Refresh token rotates both tokens and invalidates the old access token
    refreshed = client.post("/token", data={
        "grant_type": "refresh_token",
        "client_id": client_id,
        "refresh_token": refresh_token,
    })
    assert refreshed.status_code == 200
    new_access = refreshed.json()["access_token"]
    assert new_access != access_token
    assert client.get("/api/cart", headers={"Authorization": f"Bearer {access_token}"}).status_code == 401
    assert client.get("/api/cart", headers={"Authorization": f"Bearer {new_access}"}).status_code == 200

    # 6. Legacy Bearer login token still works on /mcp and manages connected apps
    login = client.post("/api/auth/login", json={"email": "demo@twiggy.in", "password": "demo1234"}).json()
    bearer_headers = {"Authorization": f"Bearer {login['token']}", "Accept": "application/json, text/event-stream"}
    assert client.post("/mcp", headers=bearer_headers, json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}).status_code == 200

    conns = client.get("/api/auth/connections", headers={"Authorization": f"Bearer {login['token']}"}).json()["connections"]
    assert len(conns) == 1 and conns[0]["name"] == "Claude" and conns[0]["client_id"] == client_id

    # Revoke connected app invalidates OAuth token immediately
    rev = client.delete(f"/api/auth/connections/{client_id}", headers={"Authorization": f"Bearer {login['token']}"})
    assert rev.status_code == 200
    assert client.get("/api/cart", headers={"Authorization": f"Bearer {new_access}"}).status_code == 401
    assert client.get("/api/auth/connections", headers={"Authorization": f"Bearer {login['token']}"}).json()["connections"] == []


def test_consent_cancel_returns_access_denied(oauth_client):
    client, _ = oauth_client
    callback = "http://localhost:8787/callback"
    reg = client.post("/register", json={
        "client_name": "Local Test",
        "redirect_uris": [callback],
        "token_endpoint_auth_method": "none",
    }).json()
    _, challenge = _pkce_pair()
    auth_res = client.get("/authorize", params={
        "client_id": reg["client_id"], "redirect_uri": callback, "response_type": "code",
        "code_challenge": challenge, "code_challenge_method": "S256", "state": "s1",
    }, follow_redirects=False)
    page = client.get(auth_res.headers["location"])
    req_id = re.search(r'name="req" value="([^"]+)"', page.text).group(1)
    csrf = re.search(r'name="csrf" value="([^"]+)"', page.text).group(1)

    denied = client.post("/oauth/consent", data={
        "req": req_id, "csrf": csrf, "decision": "deny",
    }, follow_redirects=False)
    assert denied.status_code == 302
    params = parse_qs(urlparse(denied.headers["location"]).query)
    assert params["error"] == ["access_denied"]
    assert params["state"] == ["s1"]
