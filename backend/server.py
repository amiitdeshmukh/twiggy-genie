import os
from contextlib import asynccontextmanager

from core.config import KEEPALIVE_SECONDS, OAUTH_SCOPES, public_base_url
import httpx
import uvicorn
from fastapi import FastAPI, Form, Query
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse


def create_app():
    """Assemble and wire the combined FastAPI app for /api, /agent, /mcp and OAuth."""
    port = int(os.getenv("PORT", "8000"))
    os.environ.setdefault("TWIGGY_API_URL", f"http://127.0.0.1:{port}/api")
    os.environ.setdefault("TWIGGY_MCP_URL", f"http://127.0.0.1:{port}/mcp")

    from agents.app import app as agent, chat_user
    from api.accounts import current_user
    from api.app import app as api
    from mcp_server.server import build_auth_settings, mcp
    from services.oauth_service import oauth_provider
    from services.oauth_ui import render_consent_page

    agent.dependency_overrides[chat_user] = current_user
    issuer = public_base_url()
    mcp.settings.auth = build_auth_settings(issuer)

    security = mcp.settings.transport_security
    host = os.getenv("RENDER_EXTERNAL_HOSTNAME")
    if host:
        security.allowed_hosts.append(host)
        security.allowed_origins.append(f"https://{host}")
    mcp_app = mcp.streamable_http_app()

    @asynccontextmanager
    async def lifespan(app):
        """Start and stop DB, MCP session manager and shared loopback HTTP pool."""
        async with (
            api.router.lifespan_context(api),
            mcp_app.router.lifespan_context(mcp_app),
            httpx.AsyncClient(base_url=os.environ["TWIGGY_API_URL"], trust_env=False,
                              limits=httpx.Limits(keepalive_expiry=KEEPALIVE_SECONDS)) as client,
        ):
            mcp_app.state.api_client = client
            yield

    app = FastAPI(lifespan=lifespan)

    @app.get("/")
    def index():
        """Return service discovery links for health, MCP and agent endpoints."""
        return {"service": "twiggy-backend", "api": "/api/health", "mcp": "/mcp", "agent": "/agent/health"}

    @app.get("/.well-known/oauth-protected-resource")
    def protected_resource_root():
        """Root alias of RFC 9728 metadata for clients that check the root well-known path."""
        return JSONResponse({
            "resource": f"{issuer}/mcp",
            "authorization_servers": [issuer],
            "scopes_supported": list(OAUTH_SCOPES),
            "bearer_methods_supported": ["header"],
        })

    @app.get("/oauth/consent", response_class=HTMLResponse)
    def consent_form(req: str = Query("")):
        """Render the OAuth 2.1 login and approval screen for a pending request."""
        pending = oauth_provider.get_pending_consent(req)
        if not pending:
            return HTMLResponse(
                render_consent_page(
                    req_id="", csrf_token="", client_name="AI Assistant",
                    error="This sign-in link expired. Please start connecting again from your AI app.",
                ),
                status_code=400,
            )
        return HTMLResponse(
            render_consent_page(req_id=req, csrf_token=pending["csrf"], client_name=pending["client_name"])
        )

    @app.post("/oauth/consent", response_class=HTMLResponse)
    def submit_consent(
        req: str = Form(""),
        csrf: str = Form(""),
        decision: str = Form("deny"),
        email: str = Form(""),
        password: str = Form(""),
    ):
        """Process OAuth consent approval or denial and redirect back to the client."""
        redirect_url, error = oauth_provider.complete_consent(
            req_id=req, csrf=csrf, decision=decision, email=email, password=password,
        )
        if redirect_url:
            return RedirectResponse(url=redirect_url, status_code=302)
        pending = oauth_provider.get_pending_consent(req)
        return HTMLResponse(
            render_consent_page(
                req_id=req,
                csrf_token=pending["csrf"] if pending else "",
                client_name=pending["client_name"] if pending else "AI Assistant",
                error=error,
                email=email,
            ),
            status_code=400,
        )

    app.mount("/api", api)
    app.mount("/agent", agent)
    app.mount("/", mcp_app)  # Routes /mcp, /.well-known/*, /register, /authorize, /token, /revoke.
    return app


app = create_app()

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")), workers=1, timeout_keep_alive=KEEPALIVE_SECONDS)
