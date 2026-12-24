# Deployment runbook

Target: Vercel Genie, Railway API and MCP as separate services, Railway PostgreSQL (preferred over Neon for fewer accounts). Accounts, service names, URLs, budgets and availability unverified. No deployment authorized/performed. Keep live link operational until 31 Jan 2027.

## Local and environment

Root Compose starts PostgreSQL 16 on localhost with volume and healthcheck. Start application processes per [README](../README.md). Dockerfiles for backend deployment are pending. Separate development and production DB. The API uses SQLite at `TWIGGY_DB` (default `twiggy.db` in its working directory), or PostgreSQL when `DATABASE_URL` is set. On deploy, set `DATABASE_URL` to the persistent database and run one API instance with one worker. The API initializes the `kv` table on startup and keeps its state in memory between writes. Remaining environment names below are proposals.

| Service | Planned environment |
|---|---|
| API | DATABASE_URL, JWT_SECRET/verification configuration |
| MCP | COMMERCE_API_URL, auth verification configuration, host/port |
| Genie | MCP_URL, commerce auth URL, server-side LLM API key/model |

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
