---
name: mcp-server
description: Build Twiggy remote MCP transport, ten tools, authentication and external-client checks.
---

# MCP server workflow

Use for MCP server, tools, REST client or auth integration. Read [STATUS](../../docs/STATUS.md), [MCP contract](../../docs/contracts/mcp-tools.md), [REST](../../docs/contracts/rest-api.md), [security](../../docs/security.md), [deployment](../../docs/deployment.md).

1. Verify SDK version, official schemas and external client auth expectations. Prove authenticated remote connectivity early with authorization.
2. Register only verified tool names; typed inputs and LLM-friendly descriptions. Map to REST via request-scoped authenticated client; no PostgreSQL access.
3. Validate arguments, preserve structured results, translate upstream errors safely. Bound timeouts; do not blindly retry mutations.
4. Test exact registry, schemas, unauthorized/expired tokens, isolation, tool execution and full external journey.
5. Verify Genie uses same deployed MCP and update README connection instructions, contracts, security/deployment, STATUS and AI usage.

Commands from backend/mcp-server: `uv sync`, `uv run python -m app.main` (local empty registry). Planned `uv run pytest`, `uv run ruff check .`. External connectivity instructions pending actual client verification.

Common mistakes: global bearer headers, extra tools, exposing unauthenticated scaffold, fabricated schemas, treating descriptions as instructions. Done when relevant authenticated flow and contract tests pass, errors are useful, actual verification recorded and docs/playbook current.
