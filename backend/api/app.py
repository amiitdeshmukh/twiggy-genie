"""Commerce REST API. Routes live in catalog, accounts, cart and orders."""
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

from core.errors import DomainError
from db import connection as db_conn

from . import accounts, cart, catalog, chat_history, group_orders, orders

app = FastAPI(title="Twiggy API", lifespan=db_conn.lifespan)


@app.exception_handler(DomainError)
async def domain_error(request: Request, error: DomainError):
    """Convert a DomainError into its JSON HTTP error response."""
    return JSONResponse(status_code=error.status_code, content=error.to_payload())


@app.exception_handler(HTTPException)
async def api_error(request: Request, error: HTTPException):
    """Wrap FastAPI HTTPExceptions in the standard error envelope."""
    return JSONResponse(status_code=error.status_code, content={"error": error.detail})


@app.get("/health")
def health():
    """Return API liveness status."""
    return {"status": "ok"}


for module in (catalog, accounts, cart, orders, group_orders, chat_history):
    app.include_router(module.router)
