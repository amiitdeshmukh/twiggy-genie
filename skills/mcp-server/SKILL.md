---
name: mcp-server
description: Build Twiggy remote MCP transport, ten tools, authentication and external-client checks.
---

# MCP server workflow

Use for MCP server, tools, REST client or auth integration. Read [STATUS](../../docs/STATUS.md), [MCP contract](../../docs/contracts/mcp-tools.md), [REST](../../docs/contracts/rest-api.md), [security](../../docs/security.md), [deployment](../../docs/deployment.md).

1. Verify SDK version, official schemas and external client auth expectations. Prove authenticated remote connectivity early with authorization.
2. Register only verified tool names; typed inputs and LLM-friendly descriptions. Map to REST via request-scoped Bearer headers on the shared REST client; no PostgreSQL access.
3. Validate arguments, preserve structured results, translate upstream errors safely. Bound timeouts; do not blindly retry mutations. Verify the optional ADD key in tools/list and forward the original caller key on retries within five minutes.
4. Test exact registry, schemas, unauthorized/expired tokens, isolation, tool execution and full external journey.
5. When integrating Genie, verify it uses the same deployed MCP. Keep the client README, contracts, security/deployment, STATUS and AI usage current.

From `backend`, run `.venv/bin/python -m mcp_server.server` and `.venv/bin/python -m pytest -q tests/mcp_server`. Follow [client setup](../../backend/mcp_server/README.md) for Streamable HTTP and Bearer headers. Use a test account and isolated API state for a local smoke.

When testing the shared entry point, use `/mcp` on the [combined backend](../../docs/deployment.md) and keep the MCP lifespan active in the parent app.

Common mistakes: global bearer headers, extra tools, exposing unauthenticated scaffold, fabricated schemas, treating descriptions as instructions. Done when relevant authenticated flow and contract tests pass, errors are useful, actual verification recorded and docs/playbook current.
