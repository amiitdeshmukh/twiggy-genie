import { ApiError } from "@/lib/api";
import { streamSse } from "@/lib/sse";

export type Message = { role: "user" | "assistant"; content: string };
export type Tool = { name: string; args: Record<string, unknown>; result?: Record<string, unknown> };
type ChatEvent =
  | { type: "status"; stage: string }
  | { type: "text"; delta: string }
  | ({ type: "tool_call" } & Pick<Tool, "name" | "args">)
  | { type: "tool_result"; name: string; result: NonNullable<Tool["result"]> }
  | { type: "error"; message: string }
  | { type: "done" };

export const cartTools = new Set([
  "view_cart", "add_to_cart", "update_cart_item", "remove_from_cart", "apply_coupon", "place_order",
]);

export async function* streamChat(message: string, history: Message[], token: string, signal: AbortSignal) {
  const response = await fetch("/agent/chat", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
    signal,
  });
  if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
    throw new ApiError("Couldn’t connect to Genie. Please try again.", response.status);
  }

  for await (const data of streamSse(response.body)) {
    const event: ChatEvent = JSON.parse(data);
    if (event.type === "done") return;
    yield event;
  }
  throw new Error("The reply was interrupted. Check your cart before repeating an action.");
}
