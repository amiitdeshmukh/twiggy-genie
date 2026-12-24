# Deployment runbook

See [decisions](decisions.md) for the approved hosting targets. Application deployment is pending. Keep the live link operational until 31 Jan 2027.

## Local and environment

Start application processes per [README](../README.md). Set `DATABASE_URL` to the appropriate Neon PostgreSQL connection string and use separate development and deployed databases. Run one API instance with one worker because it initializes `kv` on startup and keeps state in memory between writes. SQLite via `TWIGGY_DB` is reserved for isolated API tests. Dockerfiles for backend deployment are pending.

| Service | Planned environment |
|---|---|
| API | `DATABASE_URL` for Neon |
| MCP | `TWIGGY_API_URL` defaults to `http://127.0.0.1:8000`, `PORT` defaults to 8001 locally. See [MCP setup](../backend/mcp-server/README.md). |
| Genie | `NEXT_PUBLIC_API_URL` for the demo shell and `NEXT_PUBLIC_AGENT_URL` for future chat. See the [frontend example](../frontend/genie/.env.example). |
| Agent | MCP URL and server-side `GEMINI_API_KEY` for Gemini Flash. See [agent setup](../backend/agent/README.md). |

Use actual deployment-assigned ports, managed secrets, HTTPS, explicit origins as needed. Do not use development passwords in production. Pin dependency versions and commit actual lockfiles after installation.

## Deployment sequence

1. Verify Railway/Vercel accounts, pricing/quota and approval to deploy.
2. Provision the database and deploy the combined API/MCP service. Check API health first.
3. Apply Alembic upgrade and deterministic dataset seed once implemented; validate counts and IDs. Never reset existing evaluator state.
4. Validate the deployed MCP endpoint with external clients using Bearer auth. Verify any additional OAuth requirement.
5. Deploy Genie, configure server-side auth/MCP/model; verify login, streaming, mobile layout and complete order journey.
6. Test external client user ownership, HTTPS, restart persistence and production smoke. Add live URLs, evaluator credentials and tested MCP connection instructions to README/STATUS only when verified.

## Recovery

Inspect redacted logs and correlation IDs, health, upstream URL/port, auth expiry/audience, migration state and seed counts. For streaming issues inspect proxy timeouts and event framing. Roll back to known-good deploy with compatible schema; backup before significant migration, avoid destructive reseeding. Verify health and full journey again after rollback. Track uptime through Jan 31, billing/quota and expiring credentials. No public links until verified and authorized.
