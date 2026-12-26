---
name: backend-api
description: Develop Twiggy commerce REST, database, dataset seeding and initial evaluation workflows.
---

# Backend API workflow

Use for REST routes, persistence, rules, seed, migration or commerce/eval tests. Read [STATUS](../../docs/STATUS.md), [REST](../../docs/contracts/rest-api.md), [domain rules](../../docs/domain-rules.md), [edge cases](../../docs/edge-cases.md), [security](../../docs/security.md), [testing](../../docs/testing-and-evals.md).

## Steps

1. Verify official contract for relevant operation and resolve unknowns before implementing.
2. Inspect actual service and existing patterns. Use routes for HTTP, schemas for interfaces, models for persistence, services for rules when needed. No generic repository layer.
3. Preserve dataset IDs; validate counts/references, deterministic non-destructive seed. Use actual migrations and synchronous sessions once added.
4. Enforce authenticated ownership and server totals; define transactional boundaries and safe retry behavior for keyed ADD within five minutes including late retries after checkout per domain rules.
5. Exercise normal endpoint, failure and concurrent paths against PostgreSQL. Map relevant intents to actual outcomes.
6. Update source-of-truth docs, STATUS, AI usage and this workflow if commands change.

## Commands

From `backend/api`, run `uv sync` and `uv run --env-file ../../.env uvicorn app.main:app --reload --port 8000`. Configure the development Neon `DATABASE_URL` in the root `.env` and keep its value private. See the [deployment runbook](../../docs/deployment.md#local-and-environment) for runtime settings.

The API loads the catalog at startup. Follow the [Neon seed runbook](../../docs/deployment.md#seed-the-target-neon-database) for source priority and count checks. Run `.venv/bin/python -m pytest -q` from `backend/api` with `pytest`, `httpx` and the API dependencies including LangChain Core in the venv. Tests use temporary SQLite files. For a Neon checkout smoke, use a demo account with an empty cart, then reload the store and verify the order through its owned detail route.

Common mistakes: fabricated schema, destructive reseed, float money, trusting request user ID, splitting atomic checkout, unverified dietary assumptions. Done when contract and database-backed outcomes pass relevant tests, pending checks documented, no stale docs.
