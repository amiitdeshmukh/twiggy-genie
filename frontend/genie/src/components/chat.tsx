"use client";

import {
  ArrowUp, CakeSlice, Clock3, CookingPot, Fish, Flame, IceCreamBowl, IndianRupee, Leaf,
  RotateCcw, Salad, Sandwich, Soup, Store, Tag, Timer, Utensils, Wheat,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ToolActivity } from "@/components/tool-activity";
import { Button } from "@/components/ui/button";
import { ApiError, orderId, rupees } from "@/lib/api";
import { cartTools, streamChat, type Message, type Tool } from "@/lib/chat";

const trackLast = "Track my last order";
const cravings = [
  { text: "Something sweet", icon: CakeSlice },
  { text: "Spicy biryani", icon: Flame },
  { text: "Healthy lunch", icon: Salad },
  { text: "Street food & chaat", icon: Store },
  { text: "Veg in Pune", icon: Leaf },
  { text: "Fast delivery", icon: Timer },
  { text: "Cheap eats", icon: IndianRupee },
];

const cuisines = [
  { name: "Biryani", icon: CookingPot },
  { name: "North Indian", icon: Wheat },
  { name: "South Indian", icon: Utensils },
  { name: "Chinese", icon: Soup },
  { name: "Street Food", icon: Sandwich },
  { name: "Healthy", icon: Salad },
  { name: "Desserts", icon: IceCreamBowl },
  { name: "Seafood", icon: Fish },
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
    <section aria-label="Genie chat" className="flex h-[calc(100dvh-9.75rem-env(safe-area-inset-bottom))] min-h-80 min-w-0 flex-col rounded-2xl border border-border bg-card lg:h-[calc(100dvh-5.25rem)]">
      {turns.length ? (
        <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          onScroll={(event) => {
            const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
            follow.current = scrollHeight - scrollTop - clientHeight < 64;
          }}>
          <div className="space-y-5 p-3 sm:p-4">
            {turns.map((turn, index) => {
              const running = busy && index === turns.length - 1;
              return (
                <div key={index} className="space-y-2">
                  <p aria-label="You" className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-[4px] bg-accent px-3 py-2 text-sm whitespace-pre-wrap text-accent-foreground [overflow-wrap:anywhere]">{turn.label}</p>
                  <div className="@container min-w-0 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                      Genie
                      {running && !turn.reply && !turn.error && (
                        <span role="status" aria-label="Genie is responding" className="flex gap-1">
                          {[0, 120, 240].map((delay) => <span key={delay} style={{ animationDelay: `${delay}ms` }}
                            className="size-1 rounded-full bg-current motion-safe:animate-pulse" />)}
                        </span>
                      )}
                    </div>
                    {turn.reply && <p aria-live="polite" className="text-sm leading-[1.55] whitespace-pre-wrap [overflow-wrap:anywhere]">{formatPrices(turn.reply)}</p>}
                    {turn.tools.map((tool, toolIndex) => <ToolActivity key={toolIndex} tool={tool} busy={busy} running={running}
                      onSend={(message, label) => void send(message, label)} />)}
                    {turn.error && <div className="w-fit rounded-xl border border-destructive/15 bg-accent px-3 py-2 text-sm text-destructive">
                      <p role="alert">{turn.error}</p>
                      {turn.retry && index === turns.length - 1 && <Button size="sm" variant="outline" className="mt-2"
                        disabled={busy} onClick={() => void send(turn.message, turn.label, true)}><RotateCcw /> Retry</Button>}
                    </div>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
          <div>
            <h1 className="text-[22px] leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
              What are you craving, {firstName}?
            </h1>
            <p className="mt-1 text-[13px] text-muted-foreground">Search by dish, cuisine or neighbourhood.</p>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto rounded-lg border border-border bg-background px-3 py-2 text-xs whitespace-nowrap text-muted-foreground">
            <Tag size={14} className="shrink-0 text-primary" aria-hidden />
            <p className="[&_strong]:text-foreground">
              <strong>TWIGGY50</strong> 50% off up to ₹100 · <strong>FREEDEL</strong> free delivery · <strong>FIRSTORDER</strong> ₹75 off over ₹299
            </p>
          </div>
          <section>
            <h2 className="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Popular cravings</h2>
            <div className="flex gap-2 overflow-x-auto sm:flex-wrap">
              {cravings.map(({ text, icon: Icon }) => (
                <Button key={text} variant="outline" size="sm" className="h-8 rounded-lg bg-card text-[13px] shadow-none has-[>svg]:px-2.5"
                  onClick={() => void send(text)}>
                  <Icon className="size-3.5" />{text}
                </Button>
              ))}
            </div>
          </section>
          <section>
            <h2 className="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Browse by cuisine</h2>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {cuisines.map(({ name, icon: Icon }) => (
                <Button key={name} variant="outline"
                  className="h-auto min-h-16 min-w-0 flex-col gap-1 bg-background text-xs whitespace-normal shadow-none has-[>svg]:px-1 sm:flex-row sm:gap-2 sm:text-[13px]"
                  onClick={() => void send(`Find ${name} restaurants`)}>
                  <Icon className="size-4 text-muted-foreground" />{name}
                </Button>
              ))}
            </div>
          </section>
        </div>
      )}

      <form className="shrink-0 border-t border-border px-3 pt-1 pb-3 sm:px-4" onSubmit={(event) => {
        event.preventDefault();
        const message = draft.trim();
        if (!message || request.current) return;
        setDraft("");
        void send(message);
      }}>
        <Button type="button" size="sm" variant="ghost" className="mb-1 h-7 rounded-lg px-1 text-muted-foreground"
          disabled={busy} onClick={() => onTrack()}><Clock3 className="size-3.5" />{trackLast}</Button>
        <div className="flex items-end gap-2 rounded-xl border border-input p-1 focus-within:border-ring">
          <textarea rows={1} maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Message Genie"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Ask for a craving, cuisine or dish…"
            className="field-sizing-content max-h-32 min-h-9 min-w-0 flex-1 resize-none px-2 py-2 text-base leading-5 outline-none placeholder:text-muted-foreground sm:text-sm" />
          <Button type="submit" size="icon" className="rounded-lg" aria-label="Send message" disabled={busy || !draft.trim()}><ArrowUp /></Button>
        </div>
      </form>
    </section>
  );
}
