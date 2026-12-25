"use client";

/* Calm list rows: one photo, name, one meta line. Nothing else competes. */
import { ChevronRight, Minus, Plus, Star } from "lucide-react";
import { DietMark } from "@/components/diet-mark";
import { rupees } from "@/lib/api";
import { dishPhoto, restaurantPhoto } from "@/lib/food-images";

export type Restaurant = {
  id: string; name: string; city: string; cuisines: string[]; rating: number;
  delivery_mins: number; price_band: number; has_veg: boolean; veg_only: boolean;
};
export type Dish = {
  id: string; name: string; category: string; price: number; rating?: number;
  veg_type: string; spice_level?: number;
};
export type DishActions = {
  qtyOf: (dishId: string) => number;
  add: (dish: Dish) => void;
  setQty: (dish: Dish, qty: number) => void;
};

export function RatingPill({ rating }: { rating: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[#15803d] px-1.5 py-px text-[11.5px] font-bold text-white tabular-nums">
      {rating.toFixed(1)}<Star size={10} className="fill-current" aria-hidden />
    </span>
  );
}

export function RestaurantCard({ row, onOpen }: { row: Restaurant; onOpen: (row: Restaurant) => void }) {
  return (
    <article>
      <button type="button" aria-label={`View menu of ${row.name}`}
        className="flex w-full items-center gap-4 py-4 text-left"
        onClick={() => onOpen(row)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={restaurantPhoto(row.id, row.cuisines, 320)} alt="" loading="lazy"
          className="size-[84px] shrink-0 rounded-2xl object-cover" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[16px] leading-tight font-bold tracking-tight" title={row.name}>{row.name}</span>
            <RatingPill rating={row.rating} />
          </span>
          <span className="mt-1 block truncate text-[13px] text-muted-foreground">
            {row.cuisines.join(", ")} · {row.city}
          </span>
          <span className="mt-1.5 block text-[12.5px] font-medium tabular-nums">
            {row.delivery_mins} min · {"₹".repeat(row.price_band)}
            {row.veg_only ? " · Pure veg" : row.has_veg ? " · Veg options" : ""}
          </span>
          <span className="mt-1 block text-[12px] font-semibold text-primary">50% off up to ₹100 · TWIGGY50</span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </article>
  );
}

const addButton = "absolute bottom-0 left-1/2 flex h-8 w-[76px] -translate-x-1/2 items-center justify-center gap-0.5 rounded-[10px] border border-[#15803d]/30 bg-white text-[12.5px] font-extrabold tracking-wide text-[#15803d] uppercase opacity-100 shadow-[0_3px_10px_rgba(28,25,23,0.28)]";

export function DishCard({ row, actions }: { row: Dish; actions: DishActions }) {
  const qty = actions.qtyOf(row.id);
  return (
    <article className="flex items-center gap-4 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          <DietMark type={row.veg_type} />
          <h3 className="text-[15px] leading-snug font-bold tracking-tight [overflow-wrap:anywhere]">{row.name}</h3>
        </div>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          {row.category}
          {typeof row.rating === "number" && <> · <span className="font-bold text-[#15803d] tabular-nums">{row.rating.toFixed(1)}★</span></>}
          {!!row.spice_level && row.spice_level >= 3 && <> · Spicy</>}
        </p>
        <p className="mt-1.5 text-[15px] font-extrabold tabular-nums">{rupees(row.price)}</p>
      </div>
      <div className="relative shrink-0 pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dishPhoto(row.id, row.name, row.category, 288)} alt="" loading="lazy"
          className="size-[84px] rounded-2xl object-cover" />
        {qty === 0 ? (
          <button type="button" aria-label={`Add ${row.name}`} className={addButton}
            onClick={() => actions.add(row)}>
            <Plus className="size-4" strokeWidth={3} aria-hidden />Add
          </button>
        ) : (
          <div className={`${addButton} justify-between px-1`} role="group" aria-label={`${row.name} quantity`}>
            <button type="button" aria-label={`Decrease ${row.name} quantity`}
              className="grid size-7 place-items-center rounded-lg"
              onClick={() => actions.setQty(row, qty - 1)}>
              <Minus className="size-4" strokeWidth={3} aria-hidden />
            </button>
            <span className="min-w-4 text-center tabular-nums" aria-live="polite">{qty}</span>
            <button type="button" aria-label={`Increase ${row.name} quantity`}
              className="grid size-7 place-items-center rounded-lg"
              onClick={() => actions.add(row)}>
              <Plus className="size-4" strokeWidth={3} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
