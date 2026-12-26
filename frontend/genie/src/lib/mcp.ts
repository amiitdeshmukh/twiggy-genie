import { ApiError } from "@/lib/api";
import { retrying } from "@/lib/retry";
import { streamSse } from "@/lib/sse";

const endpoint = "/mcp-server";
const protocolVersion = "2025-11-25";
const unavailable = "Couldn’t reach Twiggy MCP. Try again.";

type RpcResponse<T> = { id?: number; result?: T; error?: { message: string } };
type ToolResult<T> = {
  structuredContent?: T;
  isError?: boolean;
  content?: { text?: string }[];
};

async function readResult<T>(response: Response, id: number): Promise<T> {
  function result(message: RpcResponse<T>) {
    if (message.error) throw new Error(message.error.message);
    if (message.result === undefined) throw new Error(unavailable);
    return message.result;
  }

  if (response.headers.get("content-type")?.includes("text/event-stream") && response.body) {
    for await (const data of streamSse(response.body)) {
      const message: RpcResponse<T> = JSON.parse(data);
      if (message.id === id) return result(message);
    }
  } else if (response.headers.get("content-type")?.includes("application/json")) {
    const message: RpcResponse<T> = await response.json();
    if (message.id === id) return result(message);
  }
  throw new Error(unavailable);
}

// Long enough for a sleeping Render instance to wake (30-60s).
const deadline = () => AbortSignal.timeout(60_000);
// One handshake per sign-in, so every later tool call is a single request.
let handshake: { token: string; headers: Promise<Headers> } | undefined;
let requestId = 0;
// Set once the server's add_to_cart declares idempotency_key.
let serverDedupesAdds = false;

async function post(headers: Headers, method: string, signal: AbortSignal, params?: object, id?: number) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", method, params, id }),
    signal,
  }).catch(() => { throw new Error(unavailable); });
  if (!response.ok) {
    handshake = undefined;
    throw new ApiError(unavailable, response.status);
  }
  return response;
}

async function connect(token: string) {
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
  });
  // Its own deadline: one screen giving up must not fail the others waiting.
  const signal = deadline();
  const id = ++requestId;
  const init = await post(headers, "initialize", signal, {
    protocolVersion, capabilities: {}, clientInfo: { name: "Twiggy Genie", version: "1.0.0" },
  }, id);
  const sessionId = init.headers.get("mcp-session-id");
  if (sessionId) headers.set("Mcp-Session-Id", sessionId);
  const negotiated = await readResult<{ protocolVersion: string }>(init, id);
  if (negotiated.protocolVersion !== protocolVersion) throw new Error("Twiggy MCP protocol is unsupported.");
  headers.set("MCP-Protocol-Version", negotiated.protocolVersion);
  await post(headers, "notifications/initialized", signal);
  const listId = ++requestId;
  const { tools } = await readResult<{ tools: { name: string; inputSchema: { properties?: object } }[] }>(
    await post(headers, "tools/list", signal, {}, listId), listId);
  const add = tools.find((tool) => tool.name === "add_to_cart");
  serverDedupesAdds = "idempotency_key" in (add?.inputSchema.properties ?? {});
  return headers;
}

async function callToolOnce<T>(
  token: string, name: string, args: Record<string, unknown>, signal: AbortSignal,
): Promise<T> {
  if (handshake?.token !== token) {
    handshake = { token, headers: connect(token) };
    handshake.headers.catch(() => { handshake = undefined; });
  }
  const headers = await handshake.headers;
  const id = ++requestId;
  const response = await post(headers, "tools/call", AbortSignal.any([signal, deadline()]),
    { name, arguments: args }, id);
  const result = await readResult<ToolResult<T>>(response, id);
  if (result.isError) {
    const message = (result.content?.[0]?.text ?? "Twiggy couldn’t complete this action.")
      .replace(/^Error executing tool \w+: /, "");
    // MCP couldn't reach the REST API: a plain Error, so it can be retried.
    if (/unavailable/i.test(message)) throw new Error(message);
    // A real "no" from the server. The status stops initial loads retrying it.
    throw new ApiError(message, message.endsWith("Valid Bearer token required") ? 401 : 422);
  }
  if (!result.structuredContent) throw new Error(unavailable);
  return result.structuredContent;
}

/* The call may or may not have reached the cart: a timeout, a dropped
   connection, a 5xx, or MCP giving up on the REST API. */
function outcomeUnknown(error: unknown) {
  if (error instanceof ApiError) return error.status >= 500;
  return error instanceof TypeError || error instanceof DOMException
    || /couldn.t reach|unavailable/i.test((error as Error).message);
}

/* retry: true only for idempotent initial loads (feed, cart, addresses) —
   they self-heal through a cold start instead of erroring.
   A call carrying an idempotency_key is re-sent once with the same key, but
   only if the server dedupes: otherwise a re-send could add the dish twice. */
export function callTool<T>(
  token: string, name: string, args: Record<string, unknown> = {},
  signal?: AbortSignal, options?: { retry?: boolean },
): Promise<T> {
  const once = (attemptSignal: AbortSignal) => callToolOnce<T>(token, name, args, attemptSignal);
  if (options?.retry) return retrying(once, signal);
  const attempt = () => once(signal ?? new AbortController().signal);
  if (!args.idempotency_key) return attempt();
  return attempt().catch((error: unknown) => {
    if (signal?.aborted || !serverDedupesAdds || !outcomeUnknown(error)) throw error;
    return attempt();
  });
}
