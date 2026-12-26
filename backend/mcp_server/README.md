# Twiggy MCP server

Start the [REST API](../../README.md#local-setup), then run from `backend/`:

```sh
.venv/bin/python -m mcp_server.server
```

The local Streamable HTTP endpoint is `http://127.0.0.1:8001/mcp`.
Set `PORT` to override 8001 and `TWIGGY_API_URL` to override the REST base URL
(`http://127.0.0.1:8000`). Run the MCP tests with `.venv/bin/python -m pytest -q tests/mcp_server`.
For the combined backend, use `/mcp` on the shared port. Its REST base URL includes `/api`. See the [deployment runbook](../../docs/deployment.md).

## Connect an MCP client

Use a demo account to call `POST /auth/login` on REST. Replace
`TOKEN_FROM_LOGIN` with the response's `token` in private client settings.
Include the Bearer header on each request. Search and menu also work without login.

**Claude Code and Cursor.** Use this server entry in Claude Code's `.mcp.json`
or Cursor's `mcp.json`. For Claude Code, add `"type": "http"` alongside `url`.

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "http://127.0.0.1:8001/mcp",
      "headers": {
        "Authorization": "Bearer TOKEN_FROM_LOGIN"
      }
    }
  }
}
```

Keep token-bearing files out of Git.
[Claude Code MCP configuration](https://code.claude.com/docs/en/mcp) · [Cursor MCP configuration](https://cursor.com/docs/context/mcp)

**MCP Inspector.** Launch `npx @modelcontextprotocol/inspector` and enter:

```text
Transport: Streamable HTTP
URL: http://127.0.0.1:8001/mcp
Custom header: Authorization: Bearer TOKEN_FROM_LOGIN
```

Connect, open Tools, then list the registry or try `search_restaurants` and
`view_cart`. [MCP Inspector](https://github.com/modelcontextprotocol/inspector)

See the [tool contract](../../docs/contracts/mcp-tools.md) for arguments and REST mappings.

For `add_to_cart`, generate one `idempotency_key` per intended addition and keep it for retries. See the [MCP contract](../../docs/contracts/mcp-tools.md) for errors and replay behavior.
