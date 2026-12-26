"""Commerce REST API. Routes live in catalog, accounts, cart and orders."""
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

from . import accounts, cart, catalog, orders, store

app = FastAPI(title="Twiggy API", lifespan=store.lifespan)


@app.exception_handler(HTTPException)
async def api_error(request: Request, error: HTTPException):
    return JSONResponse(status_code=error.status_code, content={"error": error.detail})


@app.get("/health")
def health():
    return {"status": "ok"}


for module in (catalog, accounts, cart, orders):
    app.include_router(module.router)
