"use client";

/* Genie is its own screen: chat only. Typing talks to the agent;
   every tap (ADD, menu, coupon, cart) is a direct MCP call, never a prompt. */
import { ArrowUp, ArrowUpRight, LoaderCircle, Mic, MicOff, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import type { DishActions, Restaurant } from "@/components/food/food-card";
import { GenieGlyph } from "@/components/food/genie-glyph";
import { LiveOrderCard } from "@/components/chat/live-order-card";
import { Reply } from "@/components/chat/reply";
import { TurnTools } from "@/components/chat/tool-activity";
import { WorkingPhrases } from "@/components/chat/working-phrases";
import { Button } from "@/components/ui/button";
import { useVoice } from "@/hooks/use-voice";
import { api, ApiError, orderId } from "@/lib/api";
import { cartTools, streamChat, type Message, type Tool } from "@/lib/chat";
import { warmBackend } from "@/lib/retry";

type Turn = { message: string; label: string; reply: string; tools: Tool[]; error?: string; retry?: boolean; waking?: boolean };
type Suggestion = { label: string; run: () => void };

export type GenieHandle = { ask: (text: string) => void };

export function Genie({ ref, userId, token, city, prompts, actions, onExpired, onCartChange, onTrack, onOpen, onViewCart }: {
  ref: Ref<GenieHandle>; userId: string; token: string; city?: string; prompts: string[]; actions: DishActions;
  onExpired: () => void; onCartChange: () => void;
  onTrack: (id?: string, placed?: boolean) => void;
  onOpen: (row: Restaurant) => void;
  onViewCart: () => void;
}) {
  const storageKey = `twiggy-chat:${userId}`;
  const [draft, setDraft] = useState("");
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      return Array.isArray(saved) ? saved.slice(-30) : [];
    } catch {
      return [];
    }
  });
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const turnCount = useRef(turns.length);
  const voice = useVoice((transcript) => {
    setDraft(transcript);
  });
  const lastSpoken = useRef<number>(turns.length);

  useEffect(() => {
    const controller = new AbortController();
    api<{ orders: { id: string; status: string }[] }>("/orders", { signal: controller.signal }, token)
      .then(({ orders }) => {
        if (controller.signal.aborted) return;
        const latest = orders[0];
        setActiveOrderId(latest && latest.status !== "DELIVERED" && latest.status !== "CANCELLED" ? latest.id : null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [token, turns.length]);

  useEffect(() => {
    const controller = new AbortController();
    api<{ turns: Turn[] }>("/chat/history", { signal: controller.signal }, token)
      .then(({ turns: remote }) => {
        if (controller.signal.aborted || !remote.length) return;
        setTurns((current) => (current.length ? current : remote));
        turnCount.current = remote.length;
        lastSpoken.current = remote.length;
      })
      .catch(() => {});
    return () => controller.abort();
  }, [token]);

  useEffect(() => {
    try {
      if (turns.length) localStorage.setItem(storageKey, JSON.stringify(turns.slice(-30)));
      else localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage quota errors.
    }
  }, [turns, storageKey]);

  useEffect(() => {
    const latest = turns[turns.length - 1];
    if (!busy && latest?.reply && turns.length !== lastSpoken.current) {
      lastSpoken.current = turns.length;
      voice.speak(latest.reply);
    }
  }, [turns, busy, voice]);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { warmBackend(); }, []);
  // The keyboard shrinks the thread; keep the latest reply in view.
  useEffect(() => {
    const box = scroll.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      if (follow.current && turnCount.current) box.scrollTop = box.scrollHeight;
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const box = scroll.current;
    if (!box) return;
    if (turns.length > turnCount.current) {
      turnCount.current = turns.length;
      follow.current = false;
      box.querySelector(`[data-turn="${turns.length - 1}"]`)?.scrollIntoView({ block: "start" });
    } else if (follow.current) {
      box.scrollTop = box.scrollHeight;
    }
  }, [turns]);

  // Cravings carry the delivery city; the agent says so when it has to look elsewhere.
  const discover = (text: string, label = text) => void send(city ? `${text} in ${city}` : text, label);
  // Home's Genie box hands its text over here.
  useImperativeHandle(ref, () => ({
    ask: (text: string) => { if (request.current) setDraft(text); else discover(text); },
  }));

  function suggestions(turn: Turn): Suggestion[] {
    const tools = new Set(turn.tools.map((tool) => tool.name));
    const say = (message: string, label = message): Suggestion =>
      ({ label, run: () => discover(message, label) });
    if (tools.has("place_order") || tools.has("track_order")) {
      return [{ label: "Track my order", run: () => onTrack() }, say("Something sweet")];
    }
    if (tools.has("add_to_cart") || tools.has("apply_coupon") || tools.has("view_cart")) {
      return [
        { label: "View cart", run: onViewCart },
        say("Something sweet"),
      ];
    }
    if (tools.has("get_menu")) {
      return [{ label: "View cart", run: onViewCart }, say("Something sweet", "Add something sweet")];
    }
    return [say(prompts[0]), say(prompts[1]), say("Surprise me")];
  }

  async function send(message: string, label = message, retry = false) {
    if (!message || request.current) return;
    if (/\btrack\b.*\border\b|\border status\b/i.test(message) && !/\bord\w*\d/i.test(message)) {
      onTrack();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    follow.current = true;
    setBusy(true);
    const previous = retry ? turns.slice(0, -1) : turns;
    const history = previous.filter((turn) => !turn.error).slice(-3).flatMap<Message>((turn) => [
      { role: "user", content: turn.message },
      ...(turn.reply ? [{ role: "assistant" as const, content: turn.reply.slice(0, 600) }] : []),
    ]);
    let turn: Turn = { message, label, reply: "", tools: [] };
    const publish = () => setTurns([...previous, turn]);
    publish();
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(75_000)]);
          for await (const event of streamChat(message, history, token, signal)) {
            switch (event.type) {
              case "status": break;
              case "text":
                turn = { ...turn, reply: turn.reply + event.delta };
                break;
              case "tool_call":
                turn = { ...turn, tools: [...turn.tools, { name: event.name, args: event.args }] };
                break;
              case "tool_result": {
                const index = turn.tools.findIndex((tool) => tool.name === event.name && tool.result === undefined);
                const tools = [...turn.tools];
                tools[index < 0 ? tools.length : index] =
                  { name: event.name, args: tools[index]?.args ?? {}, result: event.result };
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
          break;
        } catch (error) {
          const unreachable = error instanceof ApiError || error instanceof TypeError;
          if (attempt === 0 && unreachable && !turn.tools.length && !turn.reply
            && !controller.signal.aborted
            && !(error instanceof ApiError && [401, 429].includes(error.status))) {
            turn = { ...turn, waking: true };
            publish();
            warmBackend(true);
            await new Promise((resolve) => setTimeout(resolve, 1500));
            continue;
          }
          throw error;
        }
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) { onExpired(); return; }
      const unreachable = error instanceof ApiError || error instanceof TypeError;
      const canRetry = unreachable && !turn.tools.length && !turn.reply;
      const limited = error instanceof ApiError && error.status === 429;
      turn = { ...turn, retry: canRetry, error: limited ? "Too many messages. Try again in a minute."
        : canRetry ? "Couldn't connect to Genie. Please try again."
          : "Genie's reply got cut off. Your cart shows what was added." };
      if (turn.tools.some((tool) => cartTools.has(tool.name))) onCartChange();
      publish();
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section aria-label="Genie" className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
      {activeOrderId && (
        <div className="shrink-0 border-b border-border bg-background px-4 pt-2 pb-3">
          <LiveOrderCard orderId={activeOrderId} token={token} onOpen={() => onTrack(activeOrderId)} />
        </div>
      )}
      <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onScroll={(event) => {
          const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
          follow.current = scrollHeight - scrollTop - clientHeight < 64;
        }}>
        {turns.length === 0 ? (
          <div className="flex min-h-full flex-col justify-center px-4 py-6">
            <span className="grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
              <GenieGlyph size={34} />
            </span>
            <h1 className="mt-4 text-display font-extrabold tracking-tight">What are you craving?</h1>
            <p className="mt-1 text-body text-muted-foreground">
              Say a dish, a budget or a mood. Genie finds it and fills your cart.
            </p>
            <ul className="mt-5 divide-y divide-border border-y border-border" aria-label="Try asking">
              {[...prompts, "Surprise me"].map((text) => (
                <li key={text}>
                  <button type="button" disabled={busy} onClick={() => discover(text)}
                    className="flex w-full items-center justify-between py-3.5 text-left text-body font-semibold">
                    {text}
                    <ArrowUpRight size={18} className="shrink-0 text-primary" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="space-y-6 px-4 pt-3 pb-6">
            <div className="flex justify-end">
              <button type="button" disabled={busy}
                onClick={() => {
                  setTurns([]); turnCount.current = 0; lastSpoken.current = 0;
                  void api("/chat/history", { method: "DELETE" }, token).catch(() => {});
                }}
                className="rounded-full px-3 py-1 text-[12px] font-semibold text-muted-foreground hover:bg-card hover:text-foreground">
                New chat
              </button>
            </div>
            {turns.map((turn, index) => {
              const running = busy && index === turns.length - 1;
              return (
                <motion.div key={index} data-turn={index} className="scroll-mt-4 space-y-2"
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}>
                  <p aria-label="You" className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-body whitespace-pre-wrap text-accent-foreground [overflow-wrap:anywhere]">
                    {turn.label}
                  </p>
                  <div className="@container min-w-0 space-y-1">
                    {running && !turn.reply && !turn.error &&
                      <WorkingPhrases message={turn.message} tools={turn.tools} waking={turn.waking} />}
                    {turn.reply && <Reply text={turn.reply} />}
                    <TurnTools tools={turn.tools} running={running} actions={actions} onOpen={onOpen} />
                    {(() => {
                      const orderTool = turn.tools.find(
                        (t) => (t.name === "place_order" || t.name === "track_order") && t.result && !t.result.error,
                      );
                      const oid = orderId(orderTool?.result?.order_id ?? orderTool?.result?.id);
                      return oid ? <LiveOrderCard orderId={oid} token={token} onOpen={() => onTrack(oid)} /> : null;
                    })()}
                    {turn.error && (
                      <div className="w-fit rounded-xl bg-accent px-3.5 py-2.5 text-sm text-destructive">
                        <p role="alert">{turn.error}</p>
                        {turn.retry && index === turns.length - 1 && (
                          <Button size="sm" variant="outline" className="mt-2 rounded-full" disabled={busy}
                            onClick={() => void send(turn.message, turn.label, true)}>
                            <RotateCcw /> Retry
                          </Button>
                        )}
                      </div>
                    )}
                    {index === turns.length - 1 && !busy && !turn.error && (
                      <div className="flex flex-wrap gap-2 pt-2" aria-label="Suggestions">
                        {suggestions(turn).map((chip, chipIndex) => (
                          <motion.span key={chip.label} initial={{ opacity: 0, scale: 0.92 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: chipIndex * 0.05, type: "spring", stiffness: 500, damping: 28 }}>
                            <Button type="button" variant="outline" size="sm"
                              className="h-9 rounded-full border-border bg-card px-4 text-[13px] font-semibold shadow-none"
                              onClick={chip.run}>{chip.label}</Button>
                          </motion.span>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
      <form className="shrink-0 px-4 pt-2 pb-3" onSubmit={(event) => {
        event.preventDefault();
        voice.stopListening();
        const message = draft.trim();
        if (!message || request.current) return;
        setDraft("");
        void send(message);
      }}>
        <div className="flex items-center gap-1 rounded-full border border-input bg-card py-1 pr-1 pl-4 transition-shadow focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <textarea rows={1} maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)}
            aria-label="Ask Genie" placeholder={voice.listening ? "Listening…" : "Ask Genie anything…"}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            className="field-sizing-content max-h-24 min-h-9 min-w-0 flex-1 resize-none py-2 leading-5 outline-none placeholder:text-muted-foreground" />
          <Button type="button" size="icon" variant="ghost"
            aria-label={voice.speakReplies ? "Mute voice replies" : "Speak Genie replies"}
            aria-pressed={voice.speakReplies} onClick={voice.toggleSpeak}
            className={`size-9 shrink-0 rounded-full ${voice.speakReplies ? "text-primary" : "text-muted-foreground"}`}>
            {voice.speakReplies ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </Button>
          {voice.supported && (
            <Button type="button" size="icon" variant="ghost"
              aria-label={voice.listening ? "Stop voice input" : "Speak your order"}
              aria-pressed={voice.listening} onClick={voice.toggleListening} disabled={busy}
              className={`size-9 shrink-0 rounded-full ${voice.listening ? "bg-primary/20 text-primary" : "text-muted-foreground"}`}>
              {voice.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </Button>
          )}
          <Button type="submit" size="icon" aria-label="Send message" disabled={busy || !draft.trim()}
            className="size-9 shrink-0 rounded-full disabled:bg-primary disabled:opacity-100">
            {busy ? <LoaderCircle className="size-4 motion-safe:animate-spin" /> : <ArrowUp className="size-4" />}
          </Button>
        </div>
      </form>
    </section>
  );
}
