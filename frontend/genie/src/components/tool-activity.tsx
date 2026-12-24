import { AlertCircle, Check, ChevronDown, ChevronRight, Clock3, Flame, Leaf, LoaderCircle, MapPin, Plus, Search, ShoppingBag, Star, Tag, Utensils } from "lucide-react";
import { useState } from "react";
import { DietMark } from "@/components/diet-mark";
import { Button } from "@/components/ui/button";
import { rupees } from "@/lib/api";
import type { Tool } from "@/lib/chat";

const jsonBlock = "mt-1 max-h-48 overflow-auto rounded-lg bg-background p-2 text-[11.5px] whitespace-pre-wrap [overflow-wrap:anywhere]";

const activities = {
  search_restaurants: ["Searching restaurants", Search],
  get_menu: ["Reading menu", Utensils],
  add_to_cart: ["Adding to cart", Plus],
  view_cart: ["Checking cart", ShoppingBag],
  update_cart_item: ["Updating cart", ShoppingBag],
  remove_from_cart: ["Removing from cart", ShoppingBag],
  apply_coupon: ["Applying coupon", Tag],
  list_addresses: ["Finding addresses", MapPin],
  place_order: ["Placing order", ShoppingBag],
  track_order: ["Tracking order", Clock3],
} as const;

type Restaurant = {
  id: string; name: string; city: string; cuisines: string[]; rating: number;
  delivery_mins: number; price_band: number; has_veg: boolean; veg_only: boolean;
};
type Dish = {
  id: string; name: string; category: string; price: number; rating?: number;
  veg_type: string; spice_level?: number;
};
type Send = (message: string, label: string) => void;

function Rating({ rating }: { rating: number }) {
  return <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-rating-soft px-1.5 py-0.5 text-xs font-bold text-rating tabular-nums">
    <Star size={11} className="fill-current" aria-hidden />{rating.toFixed(1)}
  </span>;
}

function Catalog({ tool, onSend, busy }: { tool: Tool; onSend: Send; busy: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const restaurants = tool.name === "search_restaurants" ? tool.result?.restaurants as Restaurant[] | undefined : undefined;
  const dishes = tool.name === "get_menu" ? tool.result?.dishes as Dish[] | undefined : undefined;
  const count = restaurants?.length ?? dishes?.length ?? 0;
  if (!count) return null;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2 @min-[36rem]:grid-cols-2">
        {restaurants?.slice(0, expanded ? count : 4).map((row) => (
          <article key={row.id} className="flex flex-col rounded-2xl border border-border bg-card p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="truncate text-[15px] font-bold tracking-tight" title={row.name}>{row.name}</h3>
              <Rating rating={row.rating} />
            </div>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">{row.cuisines.join(", ")} · {row.city}</p>
            <div className="my-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold"><Clock3 size={13} aria-hidden />{row.delivery_mins} min</span>
              <span aria-label={`Price band ${row.price_band} of 4`}>{"₹".repeat(row.price_band)}</span>
              {row.has_veg && <span className="inline-flex items-center gap-1 font-medium text-rating">
                <Leaf size={12} aria-hidden />{row.veg_only ? "Pure veg" : "Veg options"}
              </span>}
            </div>
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-dashed border-border pt-2">
              <span className="text-xs font-medium text-primary">TWIGGY50 · 50% off up to ₹100</span>
              <Button size="sm" variant="ghost" className="h-8 gap-0.5 rounded-lg px-1" disabled={busy}
                onClick={() => onSend(`Show menu of ${row.name} (${row.id})`, `Show menu of ${row.name}`)}>View menu<ChevronRight className="size-3.5" /></Button>
            </div>
          </article>
        ))}
        {dishes?.slice(0, expanded ? count : 4).map((row) => (
          <article key={row.id} className="flex flex-col rounded-2xl border border-border bg-card p-3">
            <div className="flex items-start gap-2">
              <DietMark type={row.veg_type} />
              <h3 className="text-[14.5px] font-[650] tracking-tight [overflow-wrap:anywhere]">{row.name}</h3>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span>{row.category}</span>
              {typeof row.rating === "number" && <Rating rating={row.rating} />}
              {!!row.spice_level && <span className="inline-flex text-primary" role="img" aria-label={`Spice level ${row.spice_level}`}>
                {Array.from({ length: row.spice_level }, (_, index) => <Flame size={13} key={index} aria-hidden />)}
              </span>}
            </div>
            <div className="mt-auto flex items-center justify-between gap-2 pt-2">
              <span className="text-[15px] font-bold tabular-nums">{rupees(row.price)}</span>
              <Button size="sm" variant="outline" className="h-8 gap-1 rounded-lg bg-card font-bold text-primary shadow-none" disabled={busy}
                aria-label={`Add ${row.name}`} onClick={() => onSend(`Add dish ${row.id}`, `Add ${row.name}`)}><Plus className="size-3.5" /> ADD</Button>
            </div>
          </article>
        ))}
      </div>
      {count > 4 && <Button size="sm" variant="ghost" className="h-8 rounded-lg px-1 text-primary" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : `Show all ${count}`}</Button>}
    </div>
  );
}

export function ToolActivity({ tool, busy, running, onSend }: { tool: Tool; busy: boolean; running: boolean; onSend: Send }) {
  const [label, Icon] = activities[tool.name as keyof typeof activities] ?? [tool.name, Utensils];
  const error = typeof tool.result?.error === "string" ? tool.result.error : !tool.result && !running ? "No result received." : undefined;
  const Status = error ? AlertCircle : tool.result ? Check : LoaderCircle;
  const args = Object.entries(tool.args ?? {}).map(([key, value]) => {
    if (key === "veg") return value ? (tool.name === "search_restaurants" ? "Veg options" : "Veg only") : "Veg filter off";
    if (key === "rating") return `${value}+ stars`;
    if (key === "max_delivery_mins") return `Within ${value} min`;
    return String(value).replaceAll("_", " ");
  }).filter(Boolean).join(" · ");

  return (
    <div className="space-y-2">
      <details className="group rounded-xl border border-border bg-muted text-[13px]">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2 [&::-webkit-details-marker]:hidden">
          <Icon size={14} className="shrink-0 text-muted-foreground" aria-hidden />
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 font-medium">{label}</span>
            {args && <span className="truncate text-xs text-muted-foreground">{args}</span>}
          </span>
          <Status size={14} className={error ? "shrink-0 text-destructive" : tool.result ? "shrink-0 text-rating" : "shrink-0 text-primary motion-safe:animate-spin"}
            role="img" aria-label={error ? "Failed" : tool.result ? "Complete" : "Running"} />
          <ChevronDown size={14} className="shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden />
        </summary>
        <div className="space-y-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
          <div>Arguments<pre className={jsonBlock}>{JSON.stringify(tool.args, null, 2)}</pre></div>
          {tool.result && <div>Result<pre className={jsonBlock}>{JSON.stringify(tool.result, null, 2)}</pre></div>}
        </div>
      </details>
      {error && <p className="px-2 text-xs text-destructive">{error}</p>}
      <Catalog tool={tool} onSend={onSend} busy={busy} />
    </div>
  );
}
