"use client";

/* One card per restaurant. Menu rows are text only. */
import { Minus, Plus, Star } from "lucide-react";
import { DietMark } from "@/components/food/diet-mark";
import { rupees } from "@/lib/api";
import { restaurantPhoto } from "@/lib/food-images";

export type Restaurant = {
  id: string; name: string; city: string; cuisines: string[]; rating: number;
  delivery_mins: number; price_band: number; has_veg: boolean; veg_only: boolean; is_open?: boolean;
};
export type Dish = {
  id: string; name: string; category: string; price: number; rating?: number;
  veg_type: string; spice_level?: number; prep_minutes?: number; allergens?: string[];
};
export type DishActions = {
  qtyOf: (dishId: string) => number;
  add: (dish: Dish) => void;
  setQty: (dish: Dish, qty: number) => void;
  closed?: boolean;
};

export function Rating({ value }: { value: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 font-bold text-primary tabular-nums">
      <Star size={11} className="fill-current" aria-hidden />{value.toFixed(1)}
    </span>
  );
}

export function RestaurantCard({ row, onOpen, hideCity }: {
  row: Restaurant; onOpen: (row: Restaurant) => void; hideCity?: boolean;
}) {
  const closed = row.is_open === false;
  return (
    <article>
      {/* Compact row on phones, photo card from tablet up. */}
      <button type="button" aria-label={`View menu of ${row.name}${closed ? ", closed" : ""}`}
        className="group flex w-full items-center gap-4 py-2.5 text-left sm:block sm:py-0"
        onClick={() => onOpen(row)}>
        <span className="block shrink-0 overflow-hidden rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={restaurantPhoto(row.id, row.cuisines, 800)} alt="" loading="lazy"
            className={`size-24 object-cover transition-transform duration-300 group-hover:scale-105 sm:aspect-[16/10] sm:size-auto sm:w-full ${closed ? "opacity-50 grayscale" : ""}`} />
        </span>
        <span className="block min-w-0 flex-1 sm:mt-2.5">
          <span className="flex items-center justify-between gap-3">
            <span className="truncate text-name font-bold tracking-tight" title={row.name}>{row.name}</span>
            <span className="hidden text-meta sm:block"><Rating value={row.rating} /></span>
          </span>
          <span className="mt-0.5 block truncate text-meta text-muted-foreground tabular-nums">
            {row.cuisines.join(", ")}{hideCity ? "" : ` · ${row.city}`}
            {closed
              ? <span className="font-bold text-destructive"> · Closed right now</span>
              : ` · ${row.delivery_mins} min · ₹${row.price_band * 200} for two`}
          </span>
          <span className="mt-1.5 block text-meta sm:hidden"><Rating value={row.rating} /></span>
        </span>
      </button>
    </article>
  );
}

export const addButton = "flex h-9 w-[84px] shrink-0 items-center justify-center gap-0.5 rounded-md border border-primary/50 text-[12.5px] font-extrabold tracking-wide text-primary uppercase";

export function AddControl({ dish, actions }: { dish: Dish; actions: DishActions }) {
  const qty = actions.qtyOf(dish.id);
  // The screen says "Closed right now" once; no dead buttons on every dish.
  if (actions.closed) return null;
  if (qty === 0) {
    return (
      <button type="button" aria-label={`Add ${dish.name}`} className={addButton} onClick={() => actions.add(dish)}>
        <Plus className="size-4" strokeWidth={3} aria-hidden />Add
      </button>
    );
  }
  return (
    <div className={`${addButton} justify-between px-0.5`} role="group" aria-label={`${dish.name} quantity`}>
      <button type="button" aria-label={`Decrease ${dish.name} quantity`} className="grid size-7 place-items-center"
        onClick={() => actions.setQty(dish, qty - 1)}>
        <Minus className="size-4" strokeWidth={3} aria-hidden />
      </button>
      <span className="min-w-4 text-center tabular-nums" aria-live="polite">{qty}</span>
      <button type="button" aria-label={`Increase ${dish.name} quantity`} className="grid size-7 place-items-center"
        onClick={() => actions.add(dish)}>
        <Plus className="size-4" strokeWidth={3} aria-hidden />
      </button>
    </div>
  );
}

export function DishCard({ row, actions }: { row: Dish; actions: DishActions }) {
  return (
    <article className="flex items-center gap-3 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          <DietMark type={row.veg_type} />
          <h3 className="text-body leading-snug font-bold tracking-tight [overflow-wrap:anywhere]">{row.name}</h3>
        </div>
        <p className="mt-1.5 flex items-center gap-2 text-meta text-muted-foreground">
          <span className="text-body font-extrabold text-foreground tabular-nums">{rupees(row.price)}</span>
          {typeof row.rating === "number" && <Rating value={row.rating} />}
          {!!row.spice_level && row.spice_level >= 3 && <span>· Spicy</span>}
        </p>
      </div>
      <AddControl dish={row} actions={actions} />
    </article>
  );
}
