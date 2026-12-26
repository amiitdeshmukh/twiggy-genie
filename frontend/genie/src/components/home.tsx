"use client";

/* Home does one job: find a restaurant in the delivery city. Search, cuisine and
   sort work on the loaded list, so they are instant. */
import { RotateCcw, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { RestaurantCard, type Restaurant } from "@/components/food-card";
import { Button } from "@/components/ui/button";
import { callTool } from "@/lib/mcp";

const categories = [
  "All", "Biryani", "North Indian", "South Indian", "Chinese", "Street Food", "Seafood", "Healthy", "Desserts",
] as const;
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

export function Home({ token, city, onExpired, onOpen }: {
  token: string; city?: string; onExpired: () => void; onOpen: (row: Restaurant) => void;
}) {
  const cacheKey = `twiggy-feed:${city}`;
  const [rows, setRows] = useState<Restaurant[] | null>(() => cachedFeed(cacheKey));
  const [feedError, setFeedError] = useState(false);
  const [updating, setUpdating] = useState(true);
  const [slow, setSlow] = useState(false);
  const [wakingTick, setWakingTick] = useState(0);
  const [feedReload, setFeedReload] = useState(0);
  const [category, setCategory] = useState<(typeof categories)[number]>("All");
  const [sort, setSort] = useState<keyof typeof sorts>("Top rated");
  const [query, setQuery] = useState("");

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
  }, [token, city, cacheKey, feedReload, onExpired]);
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
  const open = visible.filter((row) => row.is_open !== false).length;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-4 lg:max-w-5xl">
      <h1 className="pt-2 text-[32px] leading-[1.05] font-extrabold tracking-[-0.03em]">
        {rows === null ? "Finding kitchens" : `${open} ${open === 1 ? "kitchen" : "kitchens"}`}
        <br />{rows === null ? "near you" : "open now"}
      </h1>
      <div className="mt-1.5 flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">
          {city ? `in ${city}` : ""}
          {updating && rows !== null && <span role="status"> · Updating…</span>}
        </p>
        <select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as keyof typeof sorts)}
          className="bg-background py-1 text-[13px] font-bold text-primary">
          {Object.keys(sorts).map((name) => <option key={name}>{name}</option>)}
        </select>
      </div>

      <label className="mt-2 flex h-11 items-center gap-2.5 rounded-md bg-muted px-3.5 focus-within:ring-2 focus-within:ring-ring">
        <Search size={17} className="shrink-0 text-muted-foreground" aria-hidden />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          aria-label="Search restaurants or cuisines" placeholder="Search restaurants or cuisines"
          className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-[14.5px] placeholder:text-muted-foreground" />
      </label>

      <div className="rail -mx-4 mt-2 flex gap-5 overflow-x-auto border-b border-border px-4" aria-label="Cuisines">
        {categories.map((name) => (
          <button key={name} type="button" aria-pressed={category === name}
            onClick={() => setCategory(name)}
            className="h-11 shrink-0 border-b-[3px] border-transparent text-[14.5px] font-bold text-muted-foreground aria-pressed:border-primary aria-pressed:text-primary">
            {name}
          </button>
        ))}
      </div>

      {rows === null && !feedError && (
        <>
          {slow && <p role="status" className="pt-3 text-[13px] text-muted-foreground">
            {wakingPhrases[wakingTick % wakingPhrases.length]}</p>}
          <div role="status" aria-label="Loading restaurants">
            <div className="skeleton-row mt-3 h-52 rounded-md bg-muted" />
            {[0, 1, 2].map((row) => (
              <div key={row} className="skeleton-row flex items-center gap-4 py-2.5">
                <div className="size-24 shrink-0 rounded-md bg-muted" />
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
      {feedError && rows === null && (
        <div className="py-10 text-center">
          <p role="alert" className="font-semibold">Couldn&apos;t load restaurants.</p>
          <p className="mt-1 text-[13px] text-muted-foreground">The kitchen may still be waking up.</p>
          <Button size="sm" variant="outline" className="mt-4 rounded-full shadow-none"
            onClick={() => { setFeedError(false); setUpdating(true); setFeedReload((v) => v + 1); }}>
            <RotateCcw /> Retry
          </Button>
        </div>
      )}
      {rows !== null && (
        visible.length ? (
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-12">
            {visible.map((row, index) => (
              <RestaurantCard key={row.id} row={row} onOpen={onOpen} hideCity={!!city} hero={index === 0} />
            ))}
          </div>
        ) : <p className="py-10 text-center text-sm text-muted-foreground">No places match. Try another cuisine or name.</p>
      )}
    </div>
  );
}
