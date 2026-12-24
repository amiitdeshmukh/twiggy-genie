"use client";

import { ArrowUp, Clock3, Leaf, RotateCcw, ShoppingBag, Sparkles, Utensils } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ToolActivity } from "@/components/tool-activity";
import { Button } from "@/components/ui/button";
import { ApiError, orderId, rupees } from "@/lib/api";
import { cartTools, streamChat, type Message, type Tool } from "@/lib/chat";

const trackLast = "Track my last order";
const suggestions = [
  { text: "Find biryani restaurants", icon: Utensils },
  { text: "Veg options near Pune", icon: Leaf },
  { text: "Show my cart", icon: ShoppingBag },
  { text: trackLast, icon: Clock3 },
];

type Turn = { message: string; label: string; reply: string; tools: Tool[]; error?: string; retry?: boolean };

function formatPrices(text: string) {
  return text.replace(/₹\s*(\d[\d,]*(?:\.\d+)?)/g, (_, amount: string) => rupees(Number(amount.replaceAll(",", ""))));
}

export function Chat({ firstName, token, onExpired, onCartChange, onTrack }: {
  firstName: string; token: string; onExpired: () => void; onCartChange: () => void;
  onTrack: (id?: string, placed?: boolean) => void;
}) {
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  useEffect(() => () => request.current?.abort(), []);
  useLayoutEffect(() => {
    if (follow.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [turns]);

  async function send(message: string, label = message, retry = false) {
    if (!message || request.current) return;
    if (message.toLowerCase().replace(/[.!?]+$/, "") === trackLast.toLowerCase()) {
      onTrack();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    follow.current = true;
    setBusy(true);

    const previous = retry ? turns.slice(0, -1) : turns;
    const history = previous.filter((turn) => !turn.error).slice(-5).flatMap<Message>((turn) => [
      { role: "user", content: turn.message },
      ...(turn.reply ? [{ role: "assistant" as const, content: turn.reply.slice(0, 4000) }] : []),
    ]);
    let turn: Turn = { message, label, reply: "", tools: [] };
    const publish = () => setTurns([...previous, turn]);
    publish();

    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(75_000)]);
      for await (const event of streamChat(message, history, token, signal)) {
        switch (event.type) {
          case "text":
            turn = { ...turn, reply: turn.reply + event.delta };
            break;
          case "tool_call":
            turn = { ...turn, tools: [...turn.tools, { name: event.name, args: event.args }] };
            break;
          case "tool_result": {
            const index = turn.tools.findIndex((tool) => tool.name === event.name && tool.result === undefined);
            const tools = [...turn.tools];
            tools[index < 0 ? tools.length : index] = { name: event.name, args: tools[index]?.args ?? {}, result: event.result };
            turn = { ...turn, tools };
            if (!event.result.error) {
              if (cartTools.has(event.name)) onCartChange();
              if (event.name === "track_order" || event.name === "place_order") {
                const placed = event.name === "place_order";
                const id = orderId(placed ? event.result.id : event.result.order_id);
                if (id) onTrack(id, placed);
              }
            }
            break;
          }
          case "error":
            turn = { ...turn, error: event.message };
            break;
        }
        publish();
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) {
        onExpired();
        return;
      }
      const unreachable = error instanceof ApiError || error instanceof TypeError;
      const retry = unreachable && !turn.tools.length && !turn.reply;
      turn = { ...turn, retry, error: retry ? "Couldn’t connect to Genie. Please try again."
        : "Genie’s reply was interrupted. Check your cart before repeating an action." };
      if (turn.tools.some((tool) => cartTools.has(tool.name))) onCartChange();
      publish();
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section aria-label="Genie chat" className="flex h-[calc(100dvh-10rem)] min-h-80 min-w-0 flex-col rounded-2xl border border-border bg-card shadow-card lg:h-[calc(100dvh-7.5rem)] lg:min-h-[32rem]">
      {turns.length ? (
        <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          onScroll={(event) => {
            const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
            follow.current = scrollHeight - scrollTop - clientHeight < 64;
          }}>
          <div className="mx-auto max-w-[48rem] space-y-7 px-3 py-5 sm:px-6 sm:py-7">
            {turns.map((turn, index) => {
              const running = busy && index === turns.length - 1;
              return (
                <div key={index} className="space-y-4">
                  <p aria-label="You" className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-sm bg-accent px-4 py-2.5 text-sm whitespace-pre-wrap text-accent-foreground [overflow-wrap:anywhere]">{turn.label}</p>
                  <div className="flex items-start gap-2.5 sm:gap-3">
                    <span title="Genie" className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent text-primary sm:size-9">
                      <Sparkles size={17} aria-hidden />
                    </span>
                    <div className="@container min-w-0 flex-1 space-y-2.5">
                      <p className="text-xs font-semibold text-muted-foreground">Genie</p>
                      {running && !turn.reply && !turn.error && (
                        <div role="status" aria-label="Genie is responding" className="flex w-fit gap-1 rounded-xl bg-muted px-3 py-3">
                          {[0, 120, 240].map((delay) => <span key={delay} style={{ animationDelay: `${delay}ms` }}
                            className="size-1.5 rounded-full bg-primary/70 motion-safe:animate-bounce" />)}
                        </div>
                      )}
                      {turn.reply && <p aria-live="polite" className="text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{formatPrices(turn.reply)}</p>}
                      {turn.tools.map((tool, toolIndex) => <ToolActivity key={toolIndex} tool={tool} busy={busy} running={running}
                        onSend={(message, label) => void send(message, label)} />)}
                      {turn.error && <div className="w-fit rounded-xl border border-destructive/15 bg-[#fbece5] px-3.5 py-2.5 text-sm text-destructive">
                        <p role="alert">{turn.error}</p>
                        {turn.retry && index === turns.length - 1 && <Button size="sm" variant="outline" className="mt-2"
                          disabled={busy} onClick={() => void send(turn.message, turn.label, true)}><RotateCcw /> Retry</Button>}
                      </div>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid flex-1 place-items-center overflow-y-auto px-4 py-6 sm:px-8">
          <div className="w-full max-w-[29rem] text-center">
            <div className="mx-auto grid size-18 place-items-center rounded-[1.6rem] border border-[#eed4c0] bg-accent text-primary">
              <Sparkles size={31} strokeWidth={1.55} aria-hidden />
            </div>
            <h1 className="mt-5 text-[clamp(1.85rem,5vw,3.35rem)] leading-[1.04] font-semibold tracking-[-0.062em]">
              What sounds good,<br /> {firstName}?
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Start with a craving, a cuisine or a neighbourhood.
            </p>
            <div className="mx-auto mt-7 grid max-w-[27rem] gap-2 min-[460px]:grid-cols-2">
              {suggestions.map(({ text, icon: Icon }) => (
                <Button key={text} variant="outline" className="justify-start bg-background px-3 text-left" onClick={() => void send(text)}>
                  <Icon className="text-primary" />{text}
                </Button>
              ))}
            </div>
          </div>
        </div>
      )}

      <form className="mx-auto w-full max-w-[48rem] px-3 pt-2 pb-3 sm:px-6 sm:pb-5" onSubmit={(event) => {
        event.preventDefault();
        const message = draft.trim();
        if (!message || request.current) return;
        setDraft("");
        void send(message);
      }}>
        {turns.length > 0 && <Button type="button" size="sm" variant="ghost" className="mb-1 text-muted-foreground"
          disabled={busy} onClick={() => onTrack()}><Clock3 className="text-primary" /> {trackLast}</Button>}
        <div className="flex items-end gap-2 rounded-2xl border border-input bg-background p-2 focus-within:border-ring">
          <textarea rows={1} maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Message Genie"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Tell Genie what you’re craving…"
            className="field-sizing-content max-h-32 min-h-9 min-w-0 flex-1 resize-none px-2 py-2 text-base leading-5 outline-none placeholder:text-muted-foreground sm:text-sm" />
          <Button type="submit" size="icon" aria-label="Send message" disabled={busy || !draft.trim()}><ArrowUp /></Button>
        </div>
      </form>
    </section>
  );
}
