# Backend

One Python project serving the commerce REST API, the MCP server and the Genie agent on one port.

```
server.py        combined entry point: /api, /mcp and /agent
core/            central settings, pricing/coupon rules, domain errors
  config.py        all timeouts, limits, stages, coupon definitions
  errors.py        DomainError hierarchy mapped to HTTP JSON errors
db/              database connection lifecycle, state store, catalog loader
  connection.py    Postgres / SQLite connection & FastAPI lifespan
  store.py         state persistence (ready for normalized Postgres tables)
  data.py          catalog loading and demo users
schemas/         Pydantic request & response models (auth, cart, orders)
services/        pure business logic, zero FastAPI imports
  pricing.py       data-driven coupon evaluation & paise totals
  auth_service.py  sessions, login rate limit, saved addresses
  catalog_service.py restaurant & menu search
  cart_service.py  cart mutations, idempotent adds, coupons
  order_service.py checkout, history, delivery tracking simulator
api/             thin FastAPI routers (validate -> call service -> return)
mcp_server/      the ten MCP tools over Streamable HTTP (server.py)
agents/          Genie chat
  app.py           /chat endpoint, auth, rate limit, SSE stream
  turn.py          one turn: Gemini or fallback
  gemini.py        prompt and LangGraph tool loop
  tools.py         MCP client used by the agent
  fallback/        table-driven parser, filter relaxation & action dispatch
scripts/         seed_neon.py loads the catalog into Neon
tests/           mirrors api/, services/, db/, mcp_server/ and agents/
```

## Run and test

From `backend/`:

```sh
uv venv --python 3.12
uv pip install -r requirements.txt pytest
env -u DATABASE_URL TWIGGY_DB=/tmp/twiggy-local.db .venv/bin/python server.py
.venv/bin/python -m pytest -q
```

The command above uses a disposable local database. Do not point a second server at the live `DATABASE_URL`: one process owns the state row. `requirements.txt` is what Docker installs; keep it in step with `pyproject.toml`.

Each service can also run alone: `.venv/bin/uvicorn api.app:app --port 8000`, `.venv/bin/python -m mcp_server.server` (port 8001) and `.venv/bin/python -m agents.app` (port 8002). See the [agents](agents/README.md) and [MCP](mcp_server/README.md) notes.
