"use client";

/* Home does one job: browse restaurants. AI lives on the Genie screen —
   here it is a single quiet entry pill, nothing more. */
import { RotateCcw, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { RestaurantCard, type Restaurant } from "@/components/food-card";
import { Button } from "@/components/ui/button";
import { callTool } from "@/lib/mcp";

const categories = ["All", "Biryani", "North Indian", "South Indian", "Chinese", "Healthy", "Desserts"] as const;
const feedCacheKey = "twiggy-popular-v2";
const wakingPhrases = [
  "Waking the kitchen…",
  "First load can take up to a minute…",
  "Almost there — plating the menu…",
];

function cachedFeed(): Restaurant[] | null {
  try {
    const raw = localStorage.getItem(feedCacheKey);
    return raw ? (JSON.parse(raw) as { restaurants: Restaurant[] }).restaurants : null;
  } catch { return null; }
}

export function Home({ token, onExpired, onOpen, onGenie }: {
  token: string; onExpired: () => void;
  onOpen: (row: Restaurant) => void; onGenie: () => void;
}) {
  const [popular, setPopular] = useState<Restaurant[] | null>(cachedFeed);
  const [feedError, setFeedError] = useState(false);
  const [updating, setUpdating] = useState(true);
  const [slow, setSlow] = useState(false);
  const [wakingTick, setWakingTick] = useState(0);
  const [feedReload, setFeedReload] = useState(0);
  const [category, setCategory] = useState<(typeof categories)[number]>("All");

  useEffect(() => {
    const controller = new AbortController();
    const slowTimer = setTimeout(() => setSlow(true), 2500);
    callTool<{ restaurants: Restaurant[] }>(token, "search_restaurants", { limit: 50 },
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
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        if ((error as { status?: number }).status === 401) onExpired();
        else setFeedError(true);
      })
      .finally(() => {
        clearTimeout(slowTimer);
        if (!controller.signal.aborted) { setSlow(false); setUpdating(false); }
      });
    return () => { controller.abort(); clearTimeout(slowTimer); };
  }, [token, feedReload, onExpired]);
  useEffect(() => {
    if (!slow) return;
    const timer = setInterval(() => setWakingTick((tick) => tick + 1), 2600);
    return () => clearInterval(timer);
  }, [slow]);

  const visible = (popular ?? [])
    .filter((row) => category === "All" || row.cuisines.includes(category))
    .slice().sort((a, b) => b.rating - a.rating);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-6 lg:max-w-5xl">
      <h1 className="text-[26px] font-bold tracking-tight">What&apos;s for dinner?</h1>
      <button type="button" onClick={onGenie}
        className="mt-4 flex h-12 w-full items-center gap-2.5 rounded-full border border-border bg-white px-4 text-left text-[14.5px] text-muted-foreground shadow-[0_2px_12px_rgba(28,25,23,0.06)]">
        <Sparkles size={17} className="shrink-0 text-primary" aria-hidden />
        Ask Genie — “veg dinner for 2”
      </button>

      <div className="rail -mx-4 mt-5 flex gap-2 overflow-x-auto px-4" aria-label="Cuisines">
        {categories.map((name) => (
          <button key={name} type="button" aria-pressed={category === name}
            onClick={() => setCategory(name)}
            className={`relative h-9 shrink-0 rounded-full px-4 text-[13px] font-semibold transition-colors ${category === name
              ? "text-white" : "bg-muted text-muted-foreground"}`}>
            {category === name && <motion.span layoutId="category-pill" aria-hidden
              className="absolute inset-0 rounded-full bg-foreground"
              transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
            <span className="relative">{name}</span>
          </button>
        ))}
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <h2 className="text-[17px] font-bold tracking-tight">
          {category === "All" ? "Popular near you" : category}
        </h2>
        {updating && popular !== null && (
          <span role="status" className="text-[12px] text-muted-foreground">Updating…</span>
        )}
      </div>

      {popular === null && !feedError && (
        <>
          {slow && <p role="status" className="pt-3 text-[13px] text-muted-foreground">
            {wakingPhrases[wakingTick % wakingPhrases.length]}</p>}
          <div role="status" aria-label="Loading restaurants">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="skeleton-row flex items-center gap-4 py-4">
                <div className="size-[84px] shrink-0 rounded-2xl bg-muted" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-4 w-2/5 rounded bg-muted" />
                  <div className="h-3 w-3/5 rounded bg-muted" />
                  <div className="h-3 w-1/3 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {feedError && popular === null && (
        <div className="py-10 text-center">
          <p role="alert" className="font-semibold">Couldn&apos;t load restaurants.</p>
          <p className="mt-1 text-[13px] text-muted-foreground">The kitchen may still be waking up.</p>
          <Button size="sm" variant="outline" className="mt-4 rounded-full shadow-none"
            onClick={() => { setFeedError(false); setUpdating(true); setFeedReload((v) => v + 1); }}>
            <RotateCcw /> Retry
          </Button>
        </div>
      )}
      {popular !== null && (
        visible.length ? (
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-12">
            {visible.map((row, index) => (
              <motion.div key={row.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(index * 0.03, 0.24), duration: 0.2, ease: "easeOut" }}>
                <RestaurantCard row={row} onOpen={onOpen} />
              </motion.div>
            ))}
          </div>
        ) : <p className="py-10 text-center text-sm text-muted-foreground">No {category} places in the list yet.</p>
      )}
    </div>
  );
}
