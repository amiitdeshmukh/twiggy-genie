# Deployment runbook

Target Vercel Genie, separate Railway API and MCP services, and hosted Neon PostgreSQL. Application deployment is pending. Keep the live link operational until 31 Jan 2027.

## Local and environment

Start application processes per [README](../README.md). Set `DATABASE_URL` to the appropriate Neon PostgreSQL connection string and use separate development and deployed databases. Run one API instance with one worker because it initializes `kv` on startup and keeps state in memory between writes. SQLite via `TWIGGY_DB` is reserved for isolated API tests. Dockerfiles for backend deployment are pending.

| Service | Planned environment |
|---|---|
| API | `DATABASE_URL` required, JWT verification settings planned |
| MCP | COMMERCE_API_URL, auth verification configuration, host/port |
| Genie | MCP_URL, commerce auth URL, server-side `GEMINI_API_KEY` for Gemini Flash (planned) |

Use actual deployment-assigned ports, managed secrets, HTTPS, explicit origins as needed. Do not use development passwords in production. Pin dependency versions and commit actual lockfiles after installation.

## Deployment sequence

1. Verify Railway/Vercel accounts, pricing/quota and approval to deploy.
2. Provision DB; deploy API health first, configure service networking.
3. Apply Alembic upgrade and deterministic dataset seed once implemented; validate counts and IDs. Never reset existing evaluator state.
4. Deploy authenticated remote MCP, validate supported external client bearer/OAuth flow and tool execution on day one; do not deploy current unauthenticated scaffold publicly.
5. Deploy Genie, configure server-side auth/MCP/model; verify login, streaming, mobile layout and complete order journey.
6. Test external client user ownership, HTTPS, restart persistence and production smoke. Add live URLs, evaluator credentials and tested MCP connection instructions to README/STATUS only when verified.

## Recovery

Inspect redacted logs and correlation IDs, health, upstream URL/port, auth expiry/audience, migration state and seed counts. For streaming issues inspect proxy timeouts and event framing. Roll back to known-good deploy with compatible schema; backup before significant migration, avoid destructive reseeding. Verify health and full journey again after rollback. Track uptime through Jan 31, billing/quota and expiring credentials. No public links until verified and authorized.
