"use client";

/* Menu is its own screen: find a dish, add it. Taps call MCP directly. */
import { ArrowLeft, RotateCcw, Search, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DishGroupRow, groupDishes } from "@/components/food/dish-group";
import { Rating, type Dish, type DishActions, type Restaurant } from "@/components/food/food-card";
import { Button } from "@/components/ui/button";
import { api, humanError } from "@/lib/api";
import { callTool } from "@/lib/mcp";
import { restaurantPhoto } from "@/lib/food-images";

export function Menu({ token, restaurant, actions, onBack, onExpired }: {
  token: string; restaurant: Restaurant; actions: DishActions;
  onBack: () => void; onExpired: () => void;
}) {
  const router = useRouter();
  const [dishes, setDishes] = useState<Dish[] | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [startingGroup, setStartingGroup] = useState(false);

  async function startGroupOrder() {
    setStartingGroup(true);
    try {
      const created = await api<{ code: string }>("/group-orders", {
        method: "POST",
        body: JSON.stringify({ restaurant_id: restaurant.id }),
      }, token);
      router.push(`/group/${created.code}`);
    } catch (err) {
      setError(humanError(err, "Couldn't start group order."));
    } finally {
      setStartingGroup(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    // 50 is the tool's maximum; the default of 20 would hide dishes.
    callTool<{ dishes: Dish[] }>(token, "get_menu", { restaurant_id: restaurant.id, limit: 50 },
      controller.signal, { retry: true })
      .then((result) => { if (!controller.signal.aborted) setDishes(result.dishes); })
      .catch((err: Error) => {
        if (controller.signal.aborted) return;
        if ((err as { status?: number }).status === 401) onExpired();
        else setError(humanError(err, "Couldn't load the menu. Try again."));
      });
    return () => controller.abort();
  }, [token, restaurant.id, reload, onExpired]);

  const term = query.trim().toLowerCase();
  const closed = restaurant.is_open === false;
  const groups = groupDishes(dishes ?? []).filter((group) =>
    (!vegOnly || group.veg_type === "veg") && group.name.toLowerCase().includes(term));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={restaurantPhoto(restaurant.id, restaurant.cuisines, 1200)} alt=""
        className={`-mx-4 h-36 w-[calc(100%+2rem)] max-w-none object-cover sm:mx-0 sm:h-52 sm:w-full sm:rounded-2xl lg:h-64 ${closed ? "opacity-50 grayscale" : ""}`} />
      <div className="sticky top-0 z-10 -mx-4 bg-background px-4 pt-2 pb-2">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onBack} aria-label="Back"
            className="-ml-2 grid size-10 shrink-0 place-items-center rounded-full">
            <ArrowLeft size={20} aria-hidden />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-title leading-tight font-extrabold tracking-tight">{restaurant.name}</h1>
            <p className="flex items-center gap-1.5 text-meta text-muted-foreground">
              <Rating value={restaurant.rating} />
              <span className="truncate">· {restaurant.delivery_mins} min · {restaurant.cuisines.join(", ")}</span>
            </p>
          </div>
          {!closed && (
            <Button type="button" variant="outline" size="sm" disabled={startingGroup}
              onClick={() => void startGroupOrder()} className="h-9 shrink-0 rounded-full px-3 font-bold">
              <Users size={14} aria-hidden />{startingGroup ? "…" : "Group"}
            </Button>
          )}
        </div>
        <div className="mt-2 flex gap-2">
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-md bg-muted px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search size={16} className="shrink-0 text-muted-foreground" aria-hidden />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              aria-label="Search this menu" placeholder="Search this menu"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-[14px] placeholder:text-muted-foreground" />
          </label>
          <button type="button" aria-pressed={vegOnly} onClick={() => setVegOnly(!vegOnly)}
            className="h-10 shrink-0 rounded-md border border-border px-3 text-[13px] font-semibold aria-pressed:border-rating aria-pressed:bg-rating aria-pressed:text-background">
            Veg only
          </button>
        </div>
      </div>

      {closed && (
        <p className="rounded-lg bg-accent px-3 py-2 text-[13px] font-bold text-accent-foreground">Closed right now</p>
      )}
      {dishes === null && !error && (
        <div role="status" aria-label="Loading menu">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="skeleton-row flex items-center gap-3 py-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-2/5 rounded bg-muted" />
                <div className="h-3 w-1/4 rounded bg-muted" />
              </div>
              <div className="h-9 w-[84px] shrink-0 rounded-md bg-muted" />
            </div>
          ))}
        </div>
      )}
      {error && (
        <div className="py-10 text-center">
          <p role="alert" className="font-semibold">{error}</p>
          <Button size="sm" variant="outline" className="mt-4 rounded-full shadow-none"
            onClick={() => { setError(""); setReload((v) => v + 1); }}>
            <RotateCcw /> Retry
          </Button>
        </div>
      )}
      {dishes !== null && (
        groups.length ? (
          <div className="divide-y divide-border lg:grid lg:grid-cols-2 lg:gap-x-12 lg:divide-y-0">
            {groups.map((group) => <DishGroupRow key={group.key} group={group} actions={{ ...actions, closed }} />)}
          </div>
        ) : <p className="py-10 text-center text-sm text-muted-foreground">No dishes match.</p>
      )}
    </div>
  );
}
