"use client";

/* Menu is its own screen: restaurant, dishes, ADD. Taps call MCP directly. */
import { ArrowLeft, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { DishCard, RatingPill, type Dish, type DishActions, type Restaurant } from "@/components/food-card";
import { Button } from "@/components/ui/button";
import { humanError } from "@/lib/api";
import { restaurantPhoto } from "@/lib/food-images";
import { callTool } from "@/lib/mcp";

export function Menu({ token, restaurant, actions, onBack, onExpired }: {
  token: string; restaurant: Restaurant; actions: DishActions;
  onBack: () => void; onExpired: () => void;
}) {
  const [dishes, setDishes] = useState<Dish[] | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    callTool<{ dishes: Dish[] }>(token, "get_menu", { restaurant_id: restaurant.id },
      controller.signal, { retry: true })
      .then((result) => { if (!controller.signal.aborted) setDishes(result.dishes); })
      .catch((err: Error) => {
        if (controller.signal.aborted) return;
        if ((err as { status?: number }).status === 401) onExpired();
        else setError(humanError(err, "Couldn't load the menu. Try again."));
      });
    return () => controller.abort();
  }, [token, restaurant.id, reload, onExpired]);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-3 pb-6 lg:max-w-5xl">
      <button type="button" onClick={onBack}
        className="flex items-center gap-1 py-1 text-[14px] font-semibold text-primary">
        <ArrowLeft size={17} aria-hidden /> Back
      </button>
      <div className="mt-2 flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={restaurantPhoto(restaurant.id, restaurant.cuisines, 320)} alt=""
          className="size-[72px] shrink-0 rounded-2xl object-cover" />
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-[22px] font-bold tracking-tight">
            <span className="truncate">{restaurant.name}</span>
            <RatingPill rating={restaurant.rating} />
          </h1>
          <p className="mt-0.5 truncate text-[13px] text-muted-foreground">
            {restaurant.cuisines.join(", ")} · {restaurant.city} · {restaurant.delivery_mins} min
          </p>
          <p className="mt-0.5 text-[12.5px] font-semibold text-primary">50% off up to ₹100 · TWIGGY50</p>
        </div>
      </div>

      {dishes === null && !error && (
        <div role="status" aria-label="Loading menu" className="mt-4">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="skeleton-row flex items-center gap-4 py-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-2/5 rounded bg-muted" />
                <div className="h-3 w-1/4 rounded bg-muted" />
                <div className="h-4 w-1/5 rounded bg-muted" />
              </div>
              <div className="size-[84px] shrink-0 rounded-2xl bg-muted" />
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
        <div className="mt-2 lg:grid lg:grid-cols-2 lg:gap-x-12">
          {dishes.map((row, index) => (
            <motion.div key={row.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(index * 0.03, 0.24), duration: 0.2, ease: "easeOut" }}>
              <DishCard row={row} actions={actions} />
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
