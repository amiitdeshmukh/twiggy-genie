"use client";

import {
  ArrowLeft, ArrowUp, CakeSlice, Flame, IndianRupee, Leaf, LoaderCircle, RotateCcw, Salad, Search, Store, Timer,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RestaurantCard, type Restaurant } from "@/components/food-card";
import { Reply } from "@/components/reply";
import { ToolActivity } from "@/components/tool-activity";
import { WorkingPhrases } from "@/components/working-phrases";
import { Button } from "@/components/ui/button";
import { ApiError, orderId } from "@/lib/api";
import { cartTools, streamChat, type Message, type Tool } from "@/lib/chat";
import { callTool } from "@/lib/mcp";
import { warmBackend } from "@/lib/retry";

const cravings = [
  { text: "Something sweet", label: "Sweet", icon: CakeSlice },
  { text: "Spicy biryani", label: "Spicy biryani", icon: Flame },
  { text: "Healthy lunch", label: "Healthy", icon: Salad },
  { text: "Street food & chaat", label: "Chaat", icon: Store },
  { text: "Veg dinner for 2", label: "Veg dinner", icon: Leaf },
  { text: "Fast delivery", label: "Fast", icon: Timer },
  { text: "Biryani under ₹300", label: "Under ₹300", icon: IndianRupee },
];
const examples = [
  "Ask Genie — sweet under ₹300",
  "Ask Genie — veg dinner for 2",
  "Ask Genie — spicy biryani",
  "Ask Genie — healthy under ₹250",
];
const filters = ["All", "Veg", "Fast", "Top rated"] as const;
type Filter = (typeof filters)[number];

type Turn = { message: string; label: string; reply: string; tools: Tool[]; error?: string; retry?: boolean; waking?: boolean };

const feedCacheKey = "twiggy-popular-v1";
const wakingPhrases = [
  "Waking the kitchen…",
  "First load can take up to a minute…",
  "Almost there — plating the menu…",
];

function cachedFeed(): Restaurant[] | null {
  try {
    const raw = localStorage.getItem(feedCacheKey);
    if (raw) return (JSON.parse(raw) as { restaurants: Restaurant[] }).restaurants;
    const legacy = sessionStorage.getItem("twiggy-popular");
    return legacy ? JSON.parse(legacy) as Restaurant[] : null;
  } catch { return null; }
}

function SkeletonRows() {
  return (
    <div role="status" aria-label="Loading restaurants" className="divide-y divide-border">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="skeleton-row flex items-center gap-3 py-3">
          <div className="size-[76px] shrink-0 rounded-[10px] bg-muted" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-2/5 rounded bg-muted" />
            <div className="h-3 w-3/5 rounded bg-muted" />
            <div className="h-3 w-1/3 rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* Tappable next steps under the latest reply — a thread never dead-ends. */
function suggestions(turn: Turn): [string, string][] {
  const tools = new Set(turn.tools.map((tool) => tool.name));
  if (tools.has("place_order") || tools.has("track_order")) {
    return [["Track my order", "Track my order"], ["Something sweet", "Something sweet"],
      ["Surprise me", "Surprise me"]];
  }
  if (tools.has("get_menu")) {
    return [["Add that", "Add the first dish"], ["Show my cart", "View cart"],
      ["Something sweet", "Add something sweet"]];
  }
  if (tools.has("add_to_cart") || tools.has("apply_coupon")) {
    return [["Show my cart", "View cart"], ["Apply FREEDEL", "Apply FREEDEL"],
      ["Something sweet", "Something sweet"]];
  }
  if (tools.has("search_restaurants")) {
    return [["Open it", "Open top pick"], ["Biryani under ₹300", "Biryani under ₹300"],
      ["Something sweet", "Something sweet"], ["Surprise me", "Surprise me"]];
  }
  return [["Show comfort picks", "Comfort picks"], ["Something sweet", "Something sweet"],
    ["Spicy biryani", "Spicy biryani"], ["Veg dinner for 2", "Veg dinner for 2"],
    ["Surprise me", "Surprise me"]];
}

export function Chat({ token, onExpired, onCartChange, onTrack }: {
  token: string; onExpired: () => void; onCartChange: () => void;
  onTrack: (id?: string, placed?: boolean) => void;
}) {
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  // Stale-while-revalidate: last good feed renders instantly, then refreshes.
  const [popular, setPopular] = useState<Restaurant[] | null>(cachedFeed);
  const [feedError, setFeedError] = useState(false);
  const [updating, setUpdating] = useState(true);
  const [slow, setSlow] = useState(false);
  const [wakingTick, setWakingTick] = useState(0);
  const [feedReload, setFeedReload] = useState(0);
  const [filter, setFilter] = useState<Filter>("All");
  const [example, setExample] = useState(0);
  const request = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const turnCount = useRef(0);

  useEffect(() => () => request.current?.abort(), []);
  // Warm the agent (Render free tier sleeps) so the first ask isn't cold.
  useEffect(() => { warmBackend(); }, []);
  useEffect(() => {
    const home = () => setTurns([]);
    window.addEventListener("twiggy:home", home);
    return () => window.removeEventListener("twiggy:home", home);
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setExample((value) => (value + 1) % examples.length), 3500);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const slowTimer = setTimeout(() => setSlow(true), 2500);
    // retry: self-heals through a Render cold start (~85s budget) — the
    // error state below only appears after retries are exhausted.
    callTool<{ restaurants: Restaurant[] }>(token, "search_restaurants", { limit: 12 },
      controller.signal, { retry: true })
      .then((result) => {
        if (controller.signal.aborted) return;
        setPopular(result.restaurants);
        setFeedError(false);
        try {
          localStorage.setItem(feedCacheKey,
            JSON.stringify({ at: Date.now(), restaurants: result.restaurants }));
        } catch { /* optional */ }
      })
      .catch(() => { if (!controller.signal.aborted) setFeedError(true); })
      .finally(() => {
        clearTimeout(slowTimer);
        if (!controller.signal.aborted) { setSlow(false); setUpdating(false); }
      });
    return () => { controller.abort(); clearTimeout(slowTimer); };
  }, [token, feedReload]);
  useEffect(() => {
    if (!slow) return;
    const timer = setInterval(() => setWakingTick((tick) => tick + 1), 2600);
    return () => clearInterval(timer);
  }, [slow]);
  useLayoutEffect(() => {
    const box = scroll.current;
    if (!box) { turnCount.current = 0; return; }
    if (turns.length > turnCount.current) {
      // New turn: land on the question, not buried under tool results.
      turnCount.current = turns.length;
      follow.current = false;
      box.querySelector(`[data-turn="${turns.length - 1}"]`)
        ?.scrollIntoView({ block: "start" });
    } else if (follow.current) {
      box.scrollTop = box.scrollHeight;
    }
  }, [turns]);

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
          case "status":
            break;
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
      break;
      } catch (error) {
        // Cold start: one automatic retry while the kitchen wakes.
        const unreachable = error instanceof ApiError || error instanceof TypeError;
        if (attempt === 0 && unreachable && !turn.tools.length && !turn.reply
          && !controller.signal.aborted
          && !(error instanceof ApiError && error.status === 401)) {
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

  const visible = (popular ?? [])
    .filter((row) => filter !== "Veg" || row.has_veg)
    .filter((row) => filter !== "Fast" || row.delivery_mins <= 35)
    .slice()
    .sort((a, b) => filter === "Fast" ? a.delivery_mins - b.delivery_mins : b.rating - a.rating);

  return (
    <section aria-label="Genie" className="contents bg-background lg:flex lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-col lg:rounded-xl lg:border lg:border-border">

      <AnimatePresence mode="wait" initial={false}>
      {turns.length ? (
        <motion.div key="thread" ref={scroll} className="order-1 min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background"
          initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}
          onScroll={(event) => {
            const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
            follow.current = scrollHeight - scrollTop - clientHeight < 64;
          }}>
          <div className="space-y-4 px-3 pt-1 pb-8 sm:px-4">
            <div className="sticky top-0 z-10 -mx-3 bg-background px-3 py-2 sm:-mx-4 sm:px-4">
              <Button type="button" size="sm" variant="ghost" className="h-7 rounded-full border border-border bg-white px-2.5 text-[13px] font-semibold text-primary shadow-[0_2px_8px_rgba(28,25,23,0.12)]"
                onClick={() => setTurns([])}><ArrowLeft className="size-3.5" />Browse</Button>
            </div>
            {turns.map((turn, index) => {
              const running = busy && index === turns.length - 1;
              return (
                <motion.div key={index} data-turn={index} className="scroll-mt-12 space-y-1.5"
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}>
                  <p aria-label="You" className="ml-auto w-fit max-w-[88%] rounded-xl rounded-br-[4px] bg-accent px-3 py-1.5 text-sm whitespace-pre-wrap text-accent-foreground [overflow-wrap:anywhere]">{turn.label}</p>
                  <div className="@container min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                      Genie
                      {running && !turn.reply && !turn.error && (
                        <span className="sr-only">Genie is responding</span>
                      )}
                    </div>
                    {running && !turn.reply && !turn.error &&
                      <WorkingPhrases message={turn.message} tools={turn.tools} waking={turn.waking} />}
                    {turn.reply && <Reply text={turn.reply} />}
                    {turn.tools.map((tool, toolIndex) => <ToolActivity key={toolIndex} tool={tool} busy={busy} running={running}
                      onSend={(message, label) => void send(message, label)} />)}
                    {turn.error && <div className="w-fit rounded-lg border border-destructive/15 bg-accent px-3 py-2 text-sm text-destructive">
                      <p role="alert">{turn.error}</p>
                      {turn.retry && index === turns.length - 1 && <Button size="sm" variant="outline" className="mt-2"
                        disabled={busy} onClick={() => void send(turn.message, turn.label, true)}><RotateCcw /> Retry</Button>}
                    </div>}
                    {index === turns.length - 1 && !busy && !turn.error && (
                      <div className="flex flex-wrap gap-1.5 pt-1.5" aria-label="Suggestions">
                        {suggestions(turn).map(([message, label], chipIndex) => (
                          <motion.span key={label} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: chipIndex * 0.05, type: "spring", stiffness: 500, damping: 28 }}>
                          <Button type="button" variant="outline" size="sm"
                            className="h-8 rounded-full border-border bg-white px-3 text-[12.5px] font-semibold shadow-none"
                            onClick={() => void send(message, label)}>{label}</Button>
                          </motion.span>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      ) : (
        <motion.div key="home" className="order-1 min-h-0 flex-1 overflow-y-auto overscroll-contain bg-background"
          initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}>
          <p className="flex items-center gap-2 border-b border-dashed border-border px-3 py-1.5 text-[12px] whitespace-nowrap">
            <span className="truncate"><strong className="font-extrabold text-primary">TWIGGY50</strong>
              <span className="text-muted-foreground"> 50% off up to ₹100</span></span>
            <button type="button" className="ml-auto shrink-0 font-bold text-primary"
              onClick={() => void send("What offers are available?")}>All offers</button>
          </p>
          <div className="rail flex gap-1.5 overflow-x-auto px-3 pt-2.5 pb-1" aria-label="Popular cravings">
            {cravings.map(({ text, label, icon: Icon }, chipIndex) => (
              <motion.span key={text} className="shrink-0" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: chipIndex * 0.04, duration: 0.18 }}>
              <Button variant="outline" size="sm" disabled={busy}
                className="h-7 shrink-0 rounded-full border-border bg-white px-2.5 text-[12.5px] font-semibold shadow-none"
                onClick={() => void send(text)}>
                <Icon className="size-3.5 text-primary" />{label}
              </Button>
              </motion.span>
            ))}
          </div>
          <section aria-label="Popular near you" className="px-3 pt-1 pb-3">
            <div className="flex items-center gap-2">
              <h2 className="shrink-0 text-[15px] font-bold tracking-tight whitespace-nowrap">Popular near you</h2>
              {updating && popular !== null && (
                <span role="status" className="min-w-0 truncate text-[11.5px] font-medium text-muted-foreground">Updating…</span>
              )}
              <div className="ml-auto flex gap-1" role="group" aria-label="Filter restaurants">
                {filters.map((name) => (
                  <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}
                    className={`relative h-7 shrink-0 rounded-full px-2.5 text-[11.5px] font-bold transition-colors ${filter === name
                      ? "text-white" : "bg-muted text-muted-foreground"}`}>
                    {filter === name && <motion.span layoutId="filter-pill" aria-hidden
                      className="absolute inset-0 rounded-full bg-foreground"
                      transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                    <span className="relative">{name}</span>
                  </button>
                ))}
              </div>
            </div>
            {popular === null && !feedError && (
              <>
                {slow && <p role="status" className="pt-2 text-[12.5px] text-muted-foreground">
                  {wakingPhrases[wakingTick % wakingPhrases.length]}</p>}
                <SkeletonRows />
              </>
            )}
            {feedError && popular === null && (
              <div className="py-6 text-center">
                <p role="alert" className="text-sm font-semibold">Couldn’t load restaurants.</p>
                <p className="mt-0.5 text-[12.5px] text-muted-foreground">The kitchen may still be waking up.</p>
                <Button size="sm" variant="outline" className="mt-3 rounded-lg shadow-none"
                  onClick={() => { setFeedError(false); setUpdating(true); setFeedReload((value) => value + 1); }}><RotateCcw /> Retry</Button>
              </div>
            )}
            {popular !== null && (
              visible.length ? (
                <div className="divide-y divide-border lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0 [&>article]:border-b [&>article]:border-border">
                  {visible.map((row, rowIndex) => (
                    <motion.div key={row.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(rowIndex * 0.03, 0.24), duration: 0.2, ease: "easeOut" }}>
                      <RestaurantCard row={row} busy={busy}
                        onSend={(message, label) => void send(message, label)} />
                    </motion.div>
                  ))}
                </div>
              ) : <p className="py-6 text-center text-sm text-muted-foreground">No places match this filter yet.</p>
            )}
          </section>
        </motion.div>
      )}
      </AnimatePresence>
      <form className="order-3 shrink-0 border-t border-border bg-white px-3 pt-2 pb-2 lg:rounded-b-xl" onSubmit={(event) => {
        event.preventDefault();
        const message = draft.trim();
        if (!message || request.current) return;
        setDraft("");
        void send(message);
      }}>
        <div className="flex items-center gap-1 rounded-xl border border-input bg-white py-1 pr-1 pl-2.5 shadow-[0_2px_12px_rgba(28,25,23,0.08)] transition-shadow focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
          <Search size={16} className="shrink-0 text-primary" aria-hidden />
          <textarea rows={1} maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)}
            aria-label="Ask Genie"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={examples[example]}
            className="field-sizing-content max-h-24 min-h-8 min-w-0 flex-1 resize-none px-1.5 py-1.5 text-[14.5px] leading-5 outline-none placeholder:text-muted-foreground" />
          <Button type="submit" size="icon" aria-label="Send message" disabled={busy || !draft.trim()}
            className="size-8 shrink-0 rounded-lg bg-primary text-white hover:bg-[#9a3412] disabled:bg-primary disabled:opacity-100">
            {busy ? <LoaderCircle className="size-4 motion-safe:animate-spin" /> : <ArrowUp className="size-4" />}
          </Button>
        </div>
      </form>
    </section>
  );
}
