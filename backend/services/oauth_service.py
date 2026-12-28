"""OAuth 2.1 authorization server provider for MCP connectors (ChatGPT, Claude, Cursor).

Stores registered clients, hashed access tokens and hashed refresh tokens in db.store.
Access tokens live in the same hashed `tokens` table as REST login sessions, so both
OAuth tokens and legacy Bearer login tokens work seamlessly across MCP and REST.
"""
import secrets
from hashlib import sha256
from time import time
from urllib.parse import urlparse

from mcp.server.auth.provider import (
    AccessToken,
    AuthorizationCode,
    AuthorizationParams,
    AuthorizeError,
    OAuthAuthorizationServerProvider,
    RefreshToken,
    RegistrationError,
    construct_redirect_uri,
)
from mcp.shared.auth import OAuthClientInformationFull, OAuthToken
from pydantic import AnyUrl

from core.config import (
    OAUTH_ACCESS_TTL_SECONDS,
    OAUTH_CODE_TTL_SECONDS,
    OAUTH_CONSENT_TTL_SECONDS,
    OAUTH_REFRESH_TTL_SECONDS,
    OAUTH_SCOPES,
    public_base_url,
)
from core.errors import DomainError


def _store():
    """Lazily import db.store so MCP modules can be imported before DB config is set."""
    from db import store
    return store


def _auth_service():
    """Lazily import services.auth_service to avoid circular startup imports."""
    from services import auth_service
    return auth_service


def _digest(raw: str) -> str:
    """Return the hex SHA-256 hash of a raw token or authorization code."""
    return sha256(raw.encode()).hexdigest()


def _is_allowed_redirect(uri: AnyUrl) -> bool:
    """Allow only HTTPS redirect URIs or localhost/127.0.0.1 callbacks."""
    parsed = urlparse(str(uri))
    if parsed.scheme == "https" and parsed.hostname:
        return True
    if parsed.scheme == "http" and parsed.hostname in ("localhost", "127.0.0.1"):
        return True
    return False


class TwiggyOAuthProvider(OAuthAuthorizationServerProvider[AuthorizationCode, RefreshToken, AccessToken]):
    """In-process OAuth 2.1 provider backed by db.store (ready to move to Postgres tables in Slice B)."""

    def __init__(self) -> None:
        # Short-lived pending consent requests and one-time auth codes (5–10 min TTL).
        """Initialize in-memory stores for short-lived consent requests and auth codes."""
        self._pending: dict[str, dict] = {}
        self._codes: dict[str, dict] = {}

    def _prune_ephemeral(self) -> None:
        """Discard expired pending consent requests and unused authorization codes."""
        now = time()
        self._pending = {k: v for k, v in self._pending.items() if v["expires_at"] > now}
        self._codes = {k: v for k, v in self._codes.items() if v["expires_at"] > now}

    async def get_client(self, client_id: str) -> OAuthClientInformationFull | None:
        """Load a dynamically registered OAuth client by client_id."""
        data = _store().STATE.get("oauth_clients", {}).get(client_id)
        if not data:
            return None
        return OAuthClientInformationFull.model_validate(data)

    async def register_client(self, client_info: OAuthClientInformationFull) -> None:
        """Validate redirect URIs and persist a dynamically registered OAuth client."""
        uris = client_info.redirect_uris or []
        if not uris or not all(_is_allowed_redirect(uri) for uri in uris):
            raise RegistrationError(
                error="invalid_redirect_uri",
                error_description="Redirect URIs must use HTTPS or localhost.",
            )
        st = _store()
        with st.LOCK:
            st.save("oauth_clients", client_info.client_id, client_info.model_dump(mode="json"))

    async def authorize(self, client: OAuthClientInformationFull, params: AuthorizationParams) -> str:
        """Store a pending PKCE authorization request and redirect to the consent page."""
        self._prune_ephemeral()
        req_id = secrets.token_urlsafe(24)
        csrf = secrets.token_urlsafe(24)
        self._pending[req_id] = {
            "client_id": client.client_id,
            "client_name": client.client_name or "AI Assistant",
            "redirect_uri": str(params.redirect_uri),
            "redirect_uri_provided_explicitly": params.redirect_uri_provided_explicitly,
            "code_challenge": params.code_challenge,
            "state": params.state,
            "scopes": list(params.scopes or OAUTH_SCOPES),
            "resource": params.resource,
            "csrf": csrf,
            "expires_at": time() + OAUTH_CONSENT_TTL_SECONDS,
        }
        return f"{public_base_url()}/oauth/consent?req={req_id}"

    def get_pending_consent(self, req_id: str) -> dict | None:
        """Look up an unexpired pending consent request by req_id."""
        self._prune_ephemeral()
        return self._pending.get(req_id)

    def complete_consent(self, *, req_id: str, csrf: str, decision: str, email: str, password: str) -> tuple[str | None, str]:
        """Process the consent form. Returns (redirect_url, error_message)."""
        self._prune_ephemeral()
        pending = self._pending.get(req_id)
        if not pending or not secrets.compare_digest(pending["csrf"], csrf):
            return None, "This sign-in request expired. Please start connecting again from your AI app."

        if decision != "approve":
            self._pending.pop(req_id, None)
            return construct_redirect_uri(
                pending["redirect_uri"], error="access_denied", state=pending["state"]
            ), ""

        try:
            result = _auth_service().login(email, password)
        except DomainError as error:
            return None, error.message

        user_id = result["user"]["id"]
        self._pending.pop(req_id, None)
        raw_code = secrets.token_urlsafe(32)
        self._codes[_digest(raw_code)] = {
            "code": raw_code,
            "user_id": user_id,
            "client_id": pending["client_id"],
            "client_name": pending["client_name"],
            "scopes": pending["scopes"],
            "code_challenge": pending["code_challenge"],
            "redirect_uri": pending["redirect_uri"],
            "redirect_uri_provided_explicitly": pending["redirect_uri_provided_explicitly"],
            "resource": pending["resource"],
            "expires_at": time() + OAUTH_CODE_TTL_SECONDS,
        }
        return construct_redirect_uri(pending["redirect_uri"], code=raw_code, state=pending["state"]), ""

    async def load_authorization_code(
        self, client: OAuthClientInformationFull, authorization_code: str
    ) -> AuthorizationCode | None:
        """Load an unexpired one-time authorization code for a client."""
        self._prune_ephemeral()
        record = self._codes.get(_digest(authorization_code))
        if not record or record["client_id"] != client.client_id:
            return None
        return AuthorizationCode(
            code=authorization_code,
            scopes=record["scopes"],
            expires_at=record["expires_at"],
            client_id=record["client_id"],
            code_challenge=record["code_challenge"],
            redirect_uri=AnyUrl(record["redirect_uri"]),
            redirect_uri_provided_explicitly=record["redirect_uri_provided_explicitly"],
            resource=record["resource"],
            subject=record["user_id"],
        )

    def _mint_tokens(
        self, *, user_id: str, client_id: str, client_name: str, scopes: list[str], resource: str | None
    ) -> OAuthToken:
        """Issue a paired access and refresh token and persist only their SHA-256 digests."""
        access_raw = secrets.token_hex(32)
        refresh_raw = secrets.token_urlsafe(36)
        now = time()
        access_digest = _digest(access_raw)
        refresh_digest = _digest(refresh_raw)
        st = _store()
        with st.LOCK:
            tokens = {
                k: v for k, v in st.STATE.get("tokens", {}).items()
                if isinstance(v, dict) and v["expires_at"] > now
            }
            tokens[access_digest] = {
                "user_id": user_id,
                "expires_at": now + OAUTH_ACCESS_TTL_SECONDS,
                "kind": "oauth",
                "client_id": client_id,
                "client_name": client_name,
                "scopes": scopes,
                "resource": resource,
                "created_at": now,
                "refresh_digest": refresh_digest,
            }
            refreshes = {
                k: v for k, v in st.STATE.get("oauth_refresh_tokens", {}).items()
                if isinstance(v, dict) and v["expires_at"] > now
            }
            refreshes[refresh_digest] = {
                "user_id": user_id,
                "client_id": client_id,
                "client_name": client_name,
                "scopes": scopes,
                "resource": resource,
                "expires_at": now + OAUTH_REFRESH_TTL_SECONDS,
                "created_at": now,
                "access_digest": access_digest,
            }
            st.persist({**st.STATE, "tokens": tokens, "oauth_refresh_tokens": refreshes})
        return OAuthToken(
            access_token=access_raw,
            token_type="Bearer",
            expires_in=OAUTH_ACCESS_TTL_SECONDS,
            scope=" ".join(scopes),
            refresh_token=refresh_raw,
        )

    async def exchange_authorization_code(
        self, client: OAuthClientInformationFull, authorization_code: AuthorizationCode
    ) -> OAuthToken:
        """Consume a valid authorization code and mint OAuth access and refresh tokens."""
        record = self._codes.pop(_digest(authorization_code.code), None)
        if not record or record["client_id"] != client.client_id:
            raise AuthorizeError("invalid_request", "Authorization code is invalid or expired")
        return self._mint_tokens(
            user_id=record["user_id"],
            client_id=client.client_id,
            client_name=record["client_name"],
            scopes=record["scopes"],
            resource=record["resource"],
        )

    async def load_refresh_token(
        self, client: OAuthClientInformationFull, refresh_token: str
    ) -> RefreshToken | None:
        """Load an unexpired refresh token belonging to the requesting client."""
        record = _store().STATE.get("oauth_refresh_tokens", {}).get(_digest(refresh_token))
        if not record or record["client_id"] != client.client_id or record["expires_at"] <= time():
            return None
        return RefreshToken(
            token=refresh_token,
            client_id=record["client_id"],
            scopes=record["scopes"],
            expires_at=int(record["expires_at"]),
            resource=record.get("resource"),
            subject=record["user_id"],
        )

    async def exchange_refresh_token(
        self,
        client: OAuthClientInformationFull,
        refresh_token: RefreshToken,
        scopes: list[str],
    ) -> OAuthToken:
        """Rotate a refresh token and invalidate its previous access token."""
        old_digest = _digest(refresh_token.token)
        st = _store()
        with st.LOCK:
            refreshes = st.STATE.get("oauth_refresh_tokens", {}).copy()
            old = refreshes.pop(old_digest, None)
            if not old or old["client_id"] != client.client_id or old["expires_at"] <= time():
                raise AuthorizeError("invalid_request", "Refresh token is invalid or expired")
            tokens = st.STATE.get("tokens", {}).copy()
            if old.get("access_digest"):
                tokens.pop(old["access_digest"], None)
            st.persist({**st.STATE, "tokens": tokens, "oauth_refresh_tokens": refreshes})

        granted_scopes = scopes or old["scopes"]
        return self._mint_tokens(
            user_id=old["user_id"],
            client_id=client.client_id,
            client_name=old.get("client_name", client.client_name or "AI Assistant"),
            scopes=granted_scopes,
            resource=old.get("resource"),
        )

    async def load_access_token(self, token: str) -> AccessToken | None:
        """Verify a hashed OAuth or Bearer login token and return its AccessToken info."""
        session = _store().STATE.get("tokens", {}).get(_digest(token.strip()))
        if not isinstance(session, dict) or session["expires_at"] <= time() or _auth_service().get_user(session["user_id"]) is None:
            return None
        return AccessToken(
            token=token,
            client_id=session.get("client_id", "twiggy-bearer"),
            scopes=session.get("scopes", list(OAUTH_SCOPES)),
            expires_at=int(session["expires_at"]),
            resource=session.get("resource"),
            subject=session["user_id"],
        )

    async def revoke_token(self, token: AccessToken | RefreshToken) -> None:
        """Revoke an access or refresh token along with its paired token."""
        digest = _digest(token.token)
        st = _store()
        with st.LOCK:
            tokens = st.STATE.get("tokens", {}).copy()
            refreshes = st.STATE.get("oauth_refresh_tokens", {}).copy()
            if isinstance(token, AccessToken):
                removed = tokens.pop(digest, None)
                if removed and removed.get("refresh_digest"):
                    refreshes.pop(removed["refresh_digest"], None)
            else:
                removed = refreshes.pop(digest, None)
                if removed and removed.get("access_digest"):
                    tokens.pop(removed["access_digest"], None)
            st.persist({**st.STATE, "tokens": tokens, "oauth_refresh_tokens": refreshes})


def list_connected_apps(user_id: str) -> list[dict]:
    """Return active OAuth apps connected by this user (deduplicated by client_id)."""
    now = time()
    st = _store()
    by_client: dict[str, dict] = {}
    for session in st.STATE.get("tokens", {}).values():
        if not isinstance(session, dict) or session.get("user_id") != user_id:
            continue
        if session.get("kind") != "oauth" or session["expires_at"] <= now:
            continue
        cid = session["client_id"]
        entry = by_client.get(cid)
        if not entry or session["expires_at"] > entry["expires_at"]:
            by_client[cid] = {
                "client_id": cid,
                "name": session.get("client_name") or "AI Assistant",
                "connected_at": session.get("created_at", now),
                "expires_at": session["expires_at"],
                "scopes": session.get("scopes", list(OAUTH_SCOPES)),
            }
    for refresh in st.STATE.get("oauth_refresh_tokens", {}).values():
        if not isinstance(refresh, dict) or refresh.get("user_id") != user_id or refresh["expires_at"] <= now:
            continue
        cid = refresh["client_id"]
        if cid not in by_client:
            by_client[cid] = {
                "client_id": cid,
                "name": refresh.get("client_name") or "AI Assistant",
                "connected_at": refresh.get("created_at", now),
                "expires_at": refresh["expires_at"],
                "scopes": refresh.get("scopes", list(OAUTH_SCOPES)),
            }
    return sorted(by_client.values(), key=lambda row: row["connected_at"], reverse=True)


def revoke_connected_app(user_id: str, client_id: str) -> bool:
    """Revoke every access and refresh token for (user_id, client_id)."""
    st = _store()
    with st.LOCK:
        tokens = st.STATE.get("tokens", {})
        refreshes = st.STATE.get("oauth_refresh_tokens", {})
        kept_tokens = {
            k: v for k, v in tokens.items()
            if not (isinstance(v, dict) and v.get("user_id") == user_id and v.get("client_id") == client_id)
        }
        kept_refreshes = {
            k: v for k, v in refreshes.items()
            if not (isinstance(v, dict) and v.get("user_id") == user_id and v.get("client_id") == client_id)
        }
        changed = len(kept_tokens) != len(tokens) or len(kept_refreshes) != len(refreshes)
        if changed:
            st.persist({**st.STATE, "tokens": kept_tokens, "oauth_refresh_tokens": kept_refreshes})
        return changed


oauth_provider = TwiggyOAuthProvider()
