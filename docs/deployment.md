# Deployment runbook

One Docker service runs REST at `/api`, MCP Streamable HTTP at `/mcp`, and Genie chat at `/agent`. Keep one replica and one Uvicorn worker because the REST store holds commerce state in memory between writes. Vercel runs the Next.js frontend separately. Keep the live link available through 31 Jan 2027.

## Local and environment

From `backend/`, using Python 3.12 and the root gitignored `.env`:

```sh
uv venv --python 3.12
uv pip install -r requirements.txt
PORT=8010 uv run --no-project --env-file ../.env -- .venv/bin/python server.py
```

The service binds to `PORT` (default 8000). It derives `TWIGGY_API_URL=http://127.0.0.1:$PORT/api` and `TWIGGY_MCP_URL=http://127.0.0.1:$PORT/mcp` unless explicitly overridden. For the local Next.js frontend, set `NEXT_PUBLIC_API_URL=http://127.0.0.1:8010/api`, `NEXT_PUBLIC_AGENT_URL=http://127.0.0.1:8010/agent` and `NEXT_PUBLIC_MCP_URL=http://127.0.0.1:8010/mcp` before starting it.

## Seed the target Neon database

Keep development and deployment databases separate. Set `DATABASE_URL` in the shell or a private env file to the exact Neon database the hosted backend will use. From `backend/`, run this with the deployment env file:

```sh
uv run --no-project --env-file ../.env.deploy -- .venv/bin/python -m scripts.seed_neon ../dataset/twiggy_genie_v1
```

The seed upserts original IDs and JSON payloads in one transaction and checks for 120 restaurants and 3,000 dishes before committing. Reruns with the same dataset are safe. Commerce uses its existing `kv` table. The API loads both catalog tables on startup when populated, otherwise the local JSON files, then the built-in sample. The Docker image excludes dataset files, so seed before deploying and restart the backend after any catalog refresh.

## Live deployment (24 December 2026)

- Frontend (Vercel, project `twiggy-genie`, root directory `frontend/genie`): https://twiggy-genie-ten-alpha.vercel.app
- Backend (Render Blueprint, free Docker service `twiggy-backend`): https://twiggy-backend-1nuu.onrender.com with REST at `/api`, MCP at `/mcp`, agent at `/agent`
- Database: Neon Postgres via `DATABASE_URL` set only in Render environment variables (never in Git)
- `GEMINI_API_KEY` is not set yet, so the deterministic fallback agent runs; set it in Render to enable Gemini Flash.
- Render free tier sleeps when idle: first request after idle can take ~30-60 seconds. Keep links live through 31 Jan 2027.
- Vercel production env: `NEXT_PUBLIC_API_URL=https://twiggy-backend-1nuu.onrender.com/api`, `NEXT_PUBLIC_AGENT_URL=https://twiggy-backend-1nuu.onrender.com/agent`, `NEXT_PUBLIC_MCP_URL=https://twiggy-backend-1nuu.onrender.com/mcp`.

## Render backend

The Blueprint requests Singapore on creation to match Neon. [Render regions](https://render.com/docs/regions) are fixed after creation. Before syncing, check the existing region and the Blueprint diff. If it differs, keep the existing service running and plan any move with Amit. Confirm free Singapore capacity in the creation screen. A second writer cannot safely share the current state row.

1. In the Render dashboard, choose **New → Blueprint**. Connect `amiitdeshmukh/twiggy-genie`, choose `main`, name the Blueprint `twiggy`, and keep the root `render.yaml` path.
2. In the setup form, paste the seeded Neon connection string into `DATABASE_URL`. Paste a Gemini key into `GEMINI_API_KEY` if using Gemini, or leave it empty for fallback. The loopback URLs are automatic.
3. Review the single `twiggy-backend` Docker web service and click **Deploy Blueprint**. Once live, copy its HTTPS URL. Open `/api/health`, `/agent/health`, and `/api/restaurants?limit=1`. Expect both health checks to be OK and the restaurant total to be 120.

[Render Blueprint setup](https://render.com/docs/infrastructure-as-code) · [Blueprint reference](https://render.com/docs/blueprint-spec)

For Railway, use a single GitHub service with the repository root and `railway.json`. Add the same secret variables under **Variables**, use the Dockerfile command, and generate a public domain in **Settings → Networking**. The MCP host allowlist uses the platform-provided Render or Railway public hostname. [Railway config as code](https://docs.railway.com/config-as-code/reference)

## Vercel frontend and external MCP

1. In Vercel, choose **Add New → Project**, import the same GitHub repo from `main`, and set **Root Directory** to `frontend/genie`. Use the Next.js preset.
2. Before clicking **Deploy**, add `NEXT_PUBLIC_API_URL=https://twiggy-backend-1nuu.onrender.com/api`, `NEXT_PUBLIC_AGENT_URL=https://twiggy-backend-1nuu.onrender.com/agent` and `NEXT_PUBLIC_MCP_URL=https://twiggy-backend-1nuu.onrender.com/mcp` under **Environment Variables**, with `<be>` replaced by the live backend hostname. For an existing project, update those variables under **Settings → Environment Variables** and redeploy.
3. For an external MCP client, log in with `POST https://twiggy-backend-1nuu.onrender.com/api/auth/login` and configure Streamable HTTP at `https://twiggy-backend-1nuu.onrender.com/mcp` with the private header `Authorization: Bearer <login-token>`. List the ten tools, run a restaurant search, and read the signed-in cart. See the [MCP client setup](../backend/mcp_server/README.md#connect-an-mcp-client).
4. Verify Genie sign-in, streaming, checkout and tracking against the hosted backend. Check HTTPS, mobile layout and persistence across a backend restart. Record verified URLs and auth instructions in [STATUS](STATUS.md).

[Vercel project import](https://vercel.com/docs/projects/managing-projects) · [Vercel environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables)

## Recovery

Check redacted logs, the health routes, upstream URLs, auth and seed counts. For streaming issues, check proxy timeouts and SSE framing. Roll back to a compatible deployment and recheck the full journey.
