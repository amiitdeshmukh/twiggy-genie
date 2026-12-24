import { AlertCircle, Check, ChevronDown, Clock3, Flame, Leaf, LoaderCircle, MapPin, Plus, Search, ShoppingBag, Star, Tag, Utensils } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { rupees } from "@/lib/api";
import type { Tool } from "@/lib/chat";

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
  return <span className="inline-flex items-center gap-1 font-semibold text-foreground">
    <Star size={13} className="fill-amber-500 text-amber-600" aria-hidden />{rating.toFixed(1)}
  </span>;
}

function Catalog({ tool, onSend, busy }: { tool: Tool; onSend: Send; busy: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const restaurants = tool.name === "search_restaurants" ? tool.result?.restaurants as Restaurant[] | undefined : undefined;
  const dishes = tool.name === "get_menu" ? tool.result?.dishes as Dish[] | undefined : undefined;
  const count = restaurants?.length ?? dishes?.length ?? 0;
  if (!count) return null;

  return (
    <div className="space-y-2.5">
      <div className="grid gap-2.5 @min-[30rem]:grid-cols-2">
        {restaurants?.slice(0, expanded ? count : 2).map((row) => (
          <article key={row.id} className="flex flex-col rounded-xl border border-border bg-card p-3.5 shadow-xs">
            <h3 className="font-semibold tracking-tight [overflow-wrap:anywhere]">{row.name}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{row.cuisines.join(", ")} · {row.city}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <Rating rating={row.rating} />
              <span className="inline-flex items-center gap-1"><Clock3 size={13} aria-hidden />{row.delivery_mins} min</span>
              <span aria-label={`Price band ${row.price_band} of 4`}>{"₹".repeat(row.price_band)}</span>
            </div>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
              {row.has_veg && <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-1 text-xs font-medium text-green-800">
                <Leaf size={12} aria-hidden />{row.veg_only ? "Pure veg" : "Veg options"}
              </span>}
              <Button size="sm" variant="outline" className="ml-auto text-primary" disabled={busy}
                onClick={() => onSend(`Show menu of ${row.name} (${row.id})`, `Show menu of ${row.name}`)}>View menu</Button>
            </div>
          </article>
        ))}
        {dishes?.slice(0, expanded ? count : 2).map((row) => {
          const diet = row.veg_type === "veg" ? "Vegetarian" : row.veg_type === "egg" ? "Contains egg" : "Non-vegetarian";
          const dietColor = { Vegetarian: "text-green-700", "Contains egg": "text-amber-700", "Non-vegetarian": "text-red-700" }[diet];
          return (
            <article key={row.id} className="flex flex-col rounded-xl border border-border bg-card p-3.5 shadow-xs">
              <div className="flex items-start gap-2">
                <span role="img" aria-label={diet} title={diet}
                  className={`mt-1 grid size-3.5 shrink-0 place-items-center rounded-[3px] border ${dietColor}`}>
                  <span className="size-1.5 rounded-full bg-current" />
                </span>
                <h3 className="font-semibold tracking-tight [overflow-wrap:anywhere]">{row.name}</h3>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                <span>{row.category}</span>
                {typeof row.rating === "number" && <Rating rating={row.rating} />}
                {!!row.spice_level && <span className="inline-flex text-primary" role="img" aria-label={`Spice level ${row.spice_level}`}>
                  {Array.from({ length: row.spice_level }, (_, index) => <Flame size={13} key={index} aria-hidden />)}
                </span>}
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                <span className="text-sm font-semibold tabular-nums">{rupees(row.price)}</span>
                <Button size="sm" variant="outline" className="text-primary" disabled={busy}
                  aria-label={`Add ${row.name}`} onClick={() => onSend(`Add dish ${row.id}`, `Add ${row.name}`)}><Plus /> Add</Button>
              </div>
            </article>
          );
        })}
      </div>
      {count > 2 && <Button size="sm" variant="ghost" className="text-primary" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : `Show all ${count} ${restaurants ? "restaurants" : "dishes"}`}</Button>}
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
    <div className="space-y-2.5">
      <details className="group rounded-xl border border-border bg-background text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2.5 [&::-webkit-details-marker]:hidden">
          <Icon size={15} className="shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="font-medium">{label}</span>
            {args && <span className="ml-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{args}</span>}
          </span>
          <Status size={15} className={error ? "shrink-0 text-destructive" : tool.result ? "shrink-0 text-green-700" : "shrink-0 text-primary motion-safe:animate-spin"}
            role="img" aria-label={error ? "Failed" : tool.result ? "Complete" : "Running"} />
          <ChevronDown size={14} className="shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden />
        </summary>
        <div className="space-y-2 border-t border-border px-3 py-2.5 text-xs text-muted-foreground">
          <div>Arguments<pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-muted p-2">{JSON.stringify(tool.args, null, 2)}</pre></div>
          {tool.result && <div>Result<pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-muted p-2">{JSON.stringify(tool.result, null, 2)}</pre></div>}
        </div>
      </details>
      {error && <p className="px-2 text-xs text-destructive">{error}</p>}
      <Catalog tool={tool} onSend={onSend} busy={busy} />
    </div>
  );
}
