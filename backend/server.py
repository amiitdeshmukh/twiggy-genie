import os
from contextlib import asynccontextmanager

from core.config import KEEPALIVE_SECONDS
import httpx
import uvicorn
from fastapi import FastAPI


def create_app():
    port = int(os.getenv("PORT", "8000"))
    os.environ.setdefault("TWIGGY_API_URL", f"http://127.0.0.1:{port}/api")
    os.environ.setdefault("TWIGGY_MCP_URL", f"http://127.0.0.1:{port}/mcp")

    from agents.app import app as agent, chat_user
    from api.accounts import current_user
    from api.app import app as api
    from mcp_server.server import mcp

    agent.dependency_overrides[chat_user] = current_user

    security = mcp.settings.transport_security
    host = os.getenv("RENDER_EXTERNAL_HOSTNAME")
    if host:
        security.allowed_hosts.append(host)
        security.allowed_origins.append(f"https://{host}")
    mcp_app = mcp.streamable_http_app()

    @asynccontextmanager
    async def lifespan(app):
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
        return {"service": "twiggy-backend", "api": "/api/health", "mcp": "/mcp", "agent": "/agent/health"}

    app.mount("/api", api)
    app.mount("/agent", agent)
    app.mount("/", mcp_app)  # The SDK already routes /mcp.
    return app


app = create_app()

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")), workers=1, timeout_keep_alive=KEEPALIVE_SECONDS)
