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

async function callToolOnce<T>(
  token: string, name: string, args: Record<string, unknown> = {}, signal?: AbortSignal,
): Promise<T> {
  // Held open long enough for a sleeping Render instance to wake (30-60s).
  const deadline = AbortSignal.timeout(60_000);
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
  });

  async function post(method: string, params?: object, id?: number) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", method, params, id }),
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    }).catch(() => { throw new Error(unavailable); });
    if (!response.ok) throw new ApiError(unavailable, response.status);
    return response;
  }

  const init = await post("initialize", {
    protocolVersion, capabilities: {}, clientInfo: { name: "Twiggy Genie", version: "1.0.0" },
  }, 1);
  const sessionId = init.headers.get("mcp-session-id");
  if (sessionId) headers.set("Mcp-Session-Id", sessionId);

  try {
    const negotiated = await readResult<{ protocolVersion: string }>(init, 1);
    if (negotiated.protocolVersion !== protocolVersion) throw new Error("Twiggy MCP protocol is unsupported.");
    headers.set("MCP-Protocol-Version", negotiated.protocolVersion);
    await post("notifications/initialized");

    const response = await post("tools/call", { name, arguments: args }, 2);
    const result = await readResult<ToolResult<T>>(response, 2);
    if (result.isError) {
      const message = result.content?.[0]?.text ?? "Twiggy couldn’t complete this action.";
      if (message.endsWith("Valid Bearer token required")) throw new ApiError(message, 401);
      throw new Error(message.replace(/^Error executing tool \w+: /, ""));
    }
    if (!result.structuredContent) throw new Error(unavailable);
    return result.structuredContent;
  } finally {
    if (sessionId) {
      void fetch(endpoint, { method: "DELETE", headers, signal: AbortSignal.timeout(5_000) }).catch(() => {});
    }
  }
}

/* retry: true only for idempotent initial loads (feed, cart, addresses) —
   they self-heal through a cold start instead of erroring. */
export function callTool<T>(
  token: string, name: string, args: Record<string, unknown> = {},
  signal?: AbortSignal, options?: { retry?: boolean },
): Promise<T> {
  const once = (attemptSignal: AbortSignal) => callToolOnce<T>(token, name, args, attemptSignal);
  return options?.retry ? retrying(once, signal) : once(signal ?? new AbortController().signal);
}
