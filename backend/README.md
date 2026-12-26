# Backend

One Python project serving the commerce REST API, the MCP server and the Genie agent on one port.

```
server.py        combined entry point: /api, /mcp and /agent
api/             commerce REST API
  app.py           FastAPI app, error shape, health
  accounts.py      sign-in, sessions, saved addresses
  catalog.py       restaurants and menus
  cart.py          cart, coupons, totals
  orders.py        checkout, history, tracking
  data.py          dataset loading and demo users
  store.py         state persistence
mcp_server/      the ten MCP tools over Streamable HTTP (server.py)
agent/           Genie chat
  app.py           /chat endpoint, auth, rate limit, SSE stream
  turn.py          one turn: Gemini or fallback
  gemini.py        prompt and LangGraph tool loop
  fallback.py      rule-based intents and replies
  tools.py         MCP client used by the agent
scripts/         seed_neon.py loads the catalog into Neon
tests/           mirrors api/, mcp_server/ and agent/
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

Each service can also run alone: `.venv/bin/uvicorn api.app:app --port 8000`, `.venv/bin/python -m mcp_server.server` (port 8001) and `.venv/bin/python -m agent.app` (port 8002). See the [agent](agent/README.md) and [MCP](mcp_server/README.md) notes.
