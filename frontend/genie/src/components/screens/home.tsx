"use client";

/* Home leads with Genie, then browsing the delivery city's restaurants. Search,
   cuisine and sort work on the loaded list, so they are instant. */
import Link from "next/link";
import { ArrowUp, Mic, MicOff, RotateCcw, Search, Users } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useState } from "react";
import { RestaurantCard, type Restaurant } from "@/components/food/food-card";
import { GenieGlyph } from "@/components/food/genie-glyph";
import { GenieShowcase } from "@/components/food/genie-intro";
import { Button } from "@/components/ui/button";
import { useVoice } from "@/hooks/use-voice";
import { cuisinePhoto } from "@/lib/food-images";
import { callTool } from "@/lib/mcp";
import { cityCuisines, cityPrompts, mealSlot } from "@/lib/prompts";

const sorts = {
  "Top rated": (a: Restaurant, b: Restaurant) => b.rating - a.rating,
  Fastest: (a: Restaurant, b: Restaurant) => a.delivery_mins - b.delivery_mins,
  "Lowest price": (a: Restaurant, b: Restaurant) => a.price_band - b.price_band || b.rating - a.rating,
};
const wakingPhrases = [
  "Waking the kitchen…",
  "First load can take up to a minute…",
  "Almost there — plating the menu…",
];

function cachedFeed(key: string): Restaurant[] | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Restaurant[]) : null;
  } catch { return null; }
}

export function Home({ token, city, onExpired, onOpen, onAsk, onPrompts }: {
  token: string; city?: string; onExpired: () => void; onOpen: (row: Restaurant) => void;
  onAsk: (text: string) => void; onPrompts: (prompts: string[]) => void;
}) {
  const cacheKey = `twiggy-feed:${city}`;
  const [rows, setRows] = useState<Restaurant[] | null>(() => cachedFeed(cacheKey));
  const [feedError, setFeedError] = useState(false);
  const [updating, setUpdating] = useState(true);
  const [slow, setSlow] = useState(false);
  const [wakingTick, setWakingTick] = useState(0);
  const [feedReload, setFeedReload] = useState(0);
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState<keyof typeof sorts>("Top rated");
  const [query, setQuery] = useState("");
  const [wish, setWish] = useState("");
  const [introDone, setIntroDone] = useState(() =>
    typeof window === "undefined"
      ? true
      : Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
  );
  const voice = useVoice((transcript) => setWish(transcript));

  useEffect(() => {
    const slowTimer = setTimeout(() => setSlow(true), 2500);
    const controller = new AbortController();
    // city is undefined until the address arrives.
    if (city !== undefined) {
      callTool<{ restaurants: Restaurant[] }>(token, "search_restaurants", { q: city, limit: 50 },
        controller.signal, { retry: true })
        .then((result) => {
          if (controller.signal.aborted) return;
          setRows(result.restaurants);
          onPrompts(cityPrompts(cityCuisines(result.restaurants)));
          setFeedError(false);
          try { localStorage.setItem(cacheKey, JSON.stringify(result.restaurants)); } catch { /* optional */ }
        })
        .catch((error: Error) => {
          if (controller.signal.aborted) return;
          if ((error as { status?: number }).status === 401) onExpired();
          else setFeedError(true);
        })
        .finally(() => {
          clearTimeout(slowTimer);
          if (!controller.signal.aborted) { setSlow(false); setUpdating(false); }
        });
    }
    return () => { controller.abort(); clearTimeout(slowTimer); };
  }, [token, city, cacheKey, feedReload, onExpired, onPrompts]);
  useEffect(() => {
    if (!slow) return;
    const timer = setInterval(() => setWakingTick((tick) => tick + 1), 2600);
    return () => clearInterval(timer);
  }, [slow]);

  const term = query.trim().toLowerCase();
  const visible = (rows ?? [])
    .filter((row) => (category === "All" || row.cuisines.includes(category))
      && `${row.name} ${row.cuisines.join(" ")}`.toLowerCase().includes(term))
    // Closed places go last whatever the sort.
    .sort((a, b) => Number(a.is_open === false) - Number(b.is_open === false) || sorts[sort](a, b));
  const open = (rows ?? []).filter((row) => row.is_open !== false).length;
  const cuisines = cityCuisines(rows);

  function ask(text: string) {
    if (!text.trim()) return;
    setWish("");
    onAsk(text.trim());
  }

  return (
    <LayoutGroup>
      <div className="mx-auto w-full max-w-6xl px-4 pt-2 pb-6 lg:pt-6">
        <motion.section layout transition={{ type: "spring", stiffness: 240, damping: 28, mass: 0.9 }}
          aria-labelledby="genie-title"
          style={{
            backgroundImage: !introDone
              ? "radial-gradient(ellipse 65% 85% at 50% 45%, rgba(255, 181, 46, 0.12), transparent 72%)"
              : undefined,
          }}
          className="overflow-hidden rounded-2xl bg-accent px-4 py-4 sm:px-8 sm:py-10 sm:text-center">
          <AnimatePresence mode="wait">
            {!introDone ? (
              <GenieShowcase key="showcase" onDone={() => setIntroDone(true)} />
            ) : (
              <motion.div
                key="pill"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              >
                <p className="flex items-center gap-1.5 text-meta font-bold text-primary sm:justify-center">
                  <motion.span layoutId="genie-emblem"
                    transition={{ type: "spring", stiffness: 260, damping: 26 }}
                    className="inline-grid size-6 place-items-center rounded-md bg-primary text-primary-foreground">
                    <GenieGlyph size={14} />
                  </motion.span>
                  Genie
                </p>
                <motion.h1 id="genie-title"
                  initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-1.5 text-display font-extrabold tracking-tight">
                  {mealSlot().greeting}
                </motion.h1>
                <motion.form
                  initial={{ opacity: 0, scaleX: 0.88, y: 8 }}
                  animate={{ opacity: 1, scaleX: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 280, damping: 26, delay: 0.12 }}
                  className="mt-3 flex max-w-2xl items-center gap-2 rounded-full border border-primary/60 bg-background py-1.5 pr-1.5 pl-4 text-left focus-within:ring-2 focus-within:ring-ring sm:mx-auto sm:mt-5"
                  onSubmit={(event) => { event.preventDefault(); voice.stopListening(); ask(wish); }}>
                  <input value={wish} onChange={(event) => setWish(event.target.value)} enterKeyHint="send"
                    aria-label="Tell Genie what you want" placeholder={voice.listening ? "Listening…" : "Tell Genie what you want…"}
                    className="h-9 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" />
                  {voice.supported && (
                    <button type="button" aria-label={voice.listening ? "Stop voice input" : "Speak what you want"}
                      aria-pressed={voice.listening} onClick={voice.toggleListening}
                      className={`grid size-9 shrink-0 place-items-center rounded-full ${voice.listening ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground"}`}>
                      {voice.listening ? <MicOff size={18} aria-hidden /> : <Mic size={18} aria-hidden />}
                    </button>
                  )}
                  <button type="submit" aria-label="Send to Genie"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                    <ArrowUp size={18} strokeWidth={2.5} aria-hidden />
                  </button>
                </motion.form>
                <motion.div
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.34, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="rail -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:mt-4 sm:flex-wrap sm:justify-center sm:px-0 sm:[mask-image:none]">
                  {cityPrompts(cuisines).map((text) => (
                    <button key={text} type="button" onClick={() => ask(text)}
                      className="h-8 shrink-0 rounded-full border border-primary/30 px-3 text-meta font-semibold">
                      {text}
                    </button>
                  ))}
                  <Link href="/group"
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-primary/50 bg-primary/15 px-3 text-meta font-bold text-primary hover:bg-primary/25">
                    <Users size={13} aria-hidden />Group order
                  </Link>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        <div>

      {cuisines.length > 0 && (
        // Vertical padding keeps the selected ring from being clipped by the scroller.
        <div className="rail -mx-4 mt-2.5 flex gap-4 overflow-x-auto px-4 py-1.5 sm:mt-6 sm:gap-8" aria-label="Cuisines">
          {cuisines.map((name) => (
            <button key={name} type="button" aria-pressed={category === name}
              onClick={() => setCategory(category === name ? "All" : name)}
              className="group flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-meta font-semibold text-muted-foreground aria-pressed:text-primary sm:w-28">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cuisinePhoto(name)} alt=""
                className="size-16 rounded-full object-cover ring-offset-2 ring-offset-background group-aria-pressed:ring-2 group-aria-pressed:ring-primary sm:size-28" />
              <span className="text-center leading-tight">{name}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:mt-9">
        <h2 className="text-title font-extrabold tracking-tight">
          {rows === null ? "Restaurants" : category === "All" ? `${open} open` : category}
          {city ? ` in ${city}` : ""}
          {updating && rows !== null && (
            <span role="status" className="ml-2 text-meta font-normal text-muted-foreground">Updating…</span>
          )}
        </h2>
        <div className="flex w-full items-center gap-3 sm:w-auto">
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg bg-muted px-3 focus-within:ring-2 focus-within:ring-ring sm:w-72">
            <Search size={16} className="shrink-0 text-muted-foreground" aria-hidden />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              aria-label="Search restaurants or cuisines" placeholder="Search restaurants"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-meta placeholder:text-muted-foreground" />
          </label>
          <select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as keyof typeof sorts)}
            className="bg-background py-1 font-bold text-primary">
            {Object.keys(sorts).map((name) => <option key={name}>{name}</option>)}
          </select>
        </div>
      </div>

      {rows === null && !feedError && (
        <>
          {slow && <p role="status" className="pt-3 text-meta text-muted-foreground">
            {wakingPhrases[wakingTick % wakingPhrases.length]}</p>}
          <div role="status" aria-label="Loading restaurants" className="mt-3 sm:grid sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {[0, 1, 2].map((row) => (
              <div key={row} className="skeleton-row flex items-center gap-4 py-2.5 sm:block sm:py-0">
                <div className="size-24 shrink-0 rounded-xl bg-muted sm:aspect-[16/10] sm:size-auto" />
                <div className="min-w-0 flex-1 space-y-2 sm:mt-2.5">
                  <div className="h-4 w-2/5 rounded bg-muted" />
                  <div className="h-3 w-3/5 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {feedError && rows === null && (
        <div className="py-10 text-center">
          <p role="alert" className="font-semibold">Couldn&apos;t load restaurants.</p>
          <p className="mt-1 text-meta text-muted-foreground">The kitchen may still be waking up.</p>
          <Button size="sm" variant="outline" className="mt-4 rounded-full shadow-none"
            onClick={() => { setFeedError(false); setUpdating(true); setFeedReload((v) => v + 1); }}>
            <RotateCcw /> Retry
          </Button>
        </div>
      )}
      {rows !== null && (
        visible.length ? (
          <div className="mt-2 sm:mt-4 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-3">
            {visible.map((row) => <RestaurantCard key={row.id} row={row} onOpen={onOpen} hideCity={!!city} />)}
          </div>
        ) : <p className="py-10 text-center text-body text-muted-foreground">No places match. Try another cuisine or name.</p>
      )}
        </div>
      </div>
    </LayoutGroup>
  );
}
