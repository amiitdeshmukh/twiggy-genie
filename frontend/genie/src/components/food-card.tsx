"use client";

/* Compact list rows (Blinkit/EatClub density, our own components):
   76px photo thumb, name + green rating pill, one meta line, offer line. */
import { Check, ChevronRight, Clock3, Flame, Leaf, Plus, Star } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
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
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[5px] bg-[#15803d] px-1.5 py-px text-[11.5px] font-bold text-white tabular-nums">
      {rating.toFixed(1)}<Star size={10} className="fill-current" aria-hidden />
    </span>
  );
}

export function RestaurantCard({ row, busy, onSend }: {
  row: Restaurant; busy?: boolean; onSend: (message: string, label: string) => void;
}) {
  return (
    <article>
      <button type="button" disabled={busy} aria-label={`View menu of ${row.name}`}
        className="flex w-full items-center gap-3 py-3 text-left disabled:opacity-70"
        onClick={() => onSend(`Show menu of ${row.name} (${row.id})`, `Show menu of ${row.name}`)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={restaurantPhoto(row.id, row.cuisines, 320)} alt="" loading="lazy"
          className="size-[76px] shrink-0 rounded-[10px] object-cover ring-1 ring-border" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[15px] leading-tight font-bold tracking-tight" title={row.name}>{row.name}</span>
            <RatingPill rating={row.rating} />
          </span>
          <span className="mt-0.5 block truncate text-[12.5px] text-muted-foreground">
            {row.cuisines.join(", ")} · {row.city}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] font-medium tabular-nums">
            <span className="inline-flex items-center gap-1"><Clock3 size={12} aria-hidden />{row.delivery_mins} min</span>
            <span aria-label={`Price band ${row.price_band} of 4`}>{"₹".repeat(row.price_band)}</span>
            {row.has_veg && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#15803d]">
                <Leaf size={12} aria-hidden />{row.veg_only ? "Pure veg" : "Veg options"}
              </span>
            )}
          </span>
          <span className="mt-1 block truncate text-[11.5px] font-bold text-primary">
            50% OFF up to ₹100 · TWIGGY50
          </span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </article>
  );
}

export function DishCard({ row, busy, onSend }: {
  row: Dish; busy?: boolean; onSend: (message: string, label: string) => void;
}) {
  const [added, setAdded] = useState(false);
  return (
    <article className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1.5">
          <DietMark type={row.veg_type} />
          <h3 className="text-[14px] leading-snug font-bold tracking-tight [overflow-wrap:anywhere]">{row.name}</h3>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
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
        <p className="mt-1 text-[14.5px] font-extrabold tabular-nums">{rupees(row.price)}</p>
      </div>
      <div className="relative shrink-0 pb-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dishPhoto(row.id, row.name, row.category, 288)} alt="" loading="lazy"
          className="size-[72px] rounded-[10px] object-cover ring-1 ring-border" />
        <Button size="sm" disabled={busy} aria-label={`Add ${row.name}`}
          className={`absolute bottom-0 left-1/2 h-7 w-[68px] -translate-x-1/2 gap-0.5 rounded-lg border text-[12px] font-extrabold tracking-wide uppercase shadow-[0_2px_8px_rgba(28,25,23,0.18)] ${added
            ? "border-[#15803d] bg-[#15803d] text-white hover:bg-[#15803d]"
            : "border-border bg-white text-[#15803d] hover:bg-[#f0fdf4]"}`}
          onClick={() => {
            setAdded(true);
            setTimeout(() => setAdded(false), 1600);
            onSend(`Add dish ${row.id}`, `Add ${row.name}`);
          }}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={added ? "added" : "add"} className="flex items-center gap-0.5"
              initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.14 }}>
              {added ? <><Check className="size-3.5" />Added</> : <><Plus className="size-3.5" />Add</>}
            </motion.span>
          </AnimatePresence>
        </Button>
      </div>
    </article>
  );
}
