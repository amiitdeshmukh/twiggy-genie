import os
from contextlib import asynccontextmanager
from importlib import import_module

import httpx
import uvicorn
from fastapi import FastAPI


def create_app():
    port = int(os.getenv("PORT", "8000"))
    os.environ.setdefault("TWIGGY_API_URL", f"http://127.0.0.1:{port}/api")
    os.environ.setdefault("TWIGGY_MCP_URL", f"http://127.0.0.1:{port}/mcp")

    from agent.main import app as agent, chat_user
    from api.app.main import app as api, current_user

    agent.dependency_overrides[chat_user] = current_user

    mcp = import_module("mcp-server.app.main").mcp
    security = mcp.settings.transport_security
    for host in (os.getenv("RENDER_EXTERNAL_HOSTNAME"), os.getenv("RAILWAY_PUBLIC_DOMAIN")):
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
                              limits=httpx.Limits(keepalive_expiry=15)) as client,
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
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")), workers=1, timeout_keep_alive=15)
