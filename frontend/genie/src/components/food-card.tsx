"use client";

/* Photo-led cards following measured Blinkit/Zomato/Swiggy/EatClub patterns
   (see docs/design-reference.md), implemented in our own components. */
import { ChevronRight, Clock3, Flame, Leaf, Plus, Star } from "lucide-react";
import { DietMark } from "@/components/diet-mark";
import { Button } from "@/components/ui/button";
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

export function RatingPill({ rating }: { rating: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[#15803d] px-1.5 py-0.5 text-[12px] font-bold text-white tabular-nums">
      {rating.toFixed(1)}<Star size={11} className="fill-current" aria-hidden />
    </span>
  );
}

export function RestaurantCard({ row, busy, onSend }: {
  row: Restaurant; busy?: boolean; onSend: (message: string, label: string) => void;
}) {
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <button type="button" disabled={busy} aria-label={`View menu of ${row.name}`}
        className="relative block aspect-[16/10] w-full disabled:opacity-70"
        onClick={() => onSend(`Show menu of ${row.name} (${row.id})`, `Show menu of ${row.name}`)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={restaurantPhoto(row.id, row.cuisines)} alt="" loading="lazy"
          className="absolute inset-0 h-full w-full object-cover" />
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent px-3 pt-8 pb-2 text-left">
          <span className="text-[15px] font-extrabold tracking-tight text-white uppercase">
            50% off <span className="text-[12px] font-bold normal-case">up to ₹100 · TWIGGY50</span>
          </span>
        </span>
        <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 text-[11px] font-bold text-foreground tabular-nums">
          <Clock3 size={11} aria-hidden />{row.delivery_mins} min
        </span>
      </button>
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate text-[16px] leading-tight font-bold tracking-tight" title={row.name}>{row.name}</h3>
          <RatingPill rating={row.rating} />
        </div>
        <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
          {row.cuisines.join(", ")} · {row.city}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-medium">
          <span aria-label={`Price band ${row.price_band} of 4`} className="tabular-nums">{"₹".repeat(row.price_band)}</span>
          {row.has_veg && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#15803d]">
              <Leaf size={12} aria-hidden />{row.veg_only ? "Pure veg" : "Veg options"}
            </span>
          )}
          <span className="ml-auto inline-flex items-center text-[12.5px] font-bold text-primary">
            View menu<ChevronRight className="size-3.5" aria-hidden />
          </span>
        </div>
      </div>
    </article>
  );
}

export function DishCard({ row, busy, onSend }: {
  row: Dish; busy?: boolean; onSend: (message: string, label: string) => void;
}) {
  return (
    <article className="flex gap-3 rounded-xl border border-border bg-card p-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          <DietMark type={row.veg_type} />
          <h3 className="text-[14.5px] leading-snug font-bold tracking-tight [overflow-wrap:anywhere]">{row.name}</h3>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground">
          <span>{row.category}</span>
          {typeof row.rating === "number" && (
            <span className="inline-flex items-center gap-0.5 font-bold text-[#15803d] tabular-nums">
              <Star size={11} className="fill-current" aria-hidden />{row.rating.toFixed(1)}
            </span>
          )}
          {!!row.spice_level && (
            <span className="inline-flex text-primary" role="img" aria-label={`Spice level ${row.spice_level}`}>
              {Array.from({ length: row.spice_level }, (_, index) => <Flame size={12} key={index} aria-hidden />)}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-[15px] font-extrabold tabular-nums">{rupees(row.price)}</p>
      </div>
      <div className="relative shrink-0 pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dishPhoto(row.id, row.name, row.category)} alt="" loading="lazy"
          className="size-[104px] rounded-xl object-cover" />
        <Button size="sm" disabled={busy} aria-label={`Add ${row.name}`}
          className="absolute -bottom-0 left-1/2 h-8 w-[76px] -translate-x-1/2 gap-0.5 rounded-lg border border-border bg-white font-extrabold tracking-wide text-[#15803d] uppercase shadow-md hover:bg-[#f0fdf4]"
          onClick={() => onSend(`Add dish ${row.id}`, `Add ${row.name}`)}>
          <Plus className="size-3.5" />Add
        </Button>
      </div>
    </article>
  );
}
