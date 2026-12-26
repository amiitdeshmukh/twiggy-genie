# Twiggy Genie web

Start the [commerce API and MCP server](../../README.md#local-setup) on ports 8000 and 8001 and the [agent](../../backend/agents/README.md) on port 8002. Start Genie from this directory.

```sh
npm install
npm run dev
```

Open http://localhost:3000. Login with either seeded demo account from the sign-in screen. The browser stores the demo session locally. Cart controls, saved addresses and live tracking use MCP through the same-origin `/mcp-server` route. Cart errors offer Retry to refresh the server state. Type a message or send a suggestion chip directly. Use Enter to send and Shift+Enter for a new line. Restaurant and dish cards send menu and add requests through chat, and completed cart tools refresh the panel.

Choose Checkout in the cart, select a saved address and confirm the total. The UI submits the confirmation to the agent and opens tracking on a successful MCP order result. Track my last order and chat tracking results reopen the tracking view. See [architecture](../../ARCHITECTURE.md#boundaries-and-flows) for the data paths.

[.env.example](.env.example) lists the API, MCP and agent URLs. Set `NEXT_PUBLIC_MCP_URL` to the full upstream MCP endpoint. Set `NEXT_PUBLIC_AGENT_URL` to the agent base URL for the same-origin `/agent/chat` rewrite. The browser sends the demo bearer and up to ten recent messages with each request. Restart or rebuild Next.js after changing the endpoints.

Run `npm run lint` and `npm run build` from this directory before committing.
