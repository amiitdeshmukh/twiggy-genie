import { AlertCircle, Check, ChevronDown, Clock3, LoaderCircle, MapPin, Plus, Search, ShoppingBag, Tag, Utensils } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { DishCard, RestaurantCard, type Dish, type Restaurant } from "@/components/food-card";
import { Button } from "@/components/ui/button";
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

type Send = (message: string, label: string) => void;

function Catalog({ tool, onSend, busy }: { tool: Tool; onSend: Send; busy: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const restaurants = tool.name === "search_restaurants" ? tool.result?.restaurants as Restaurant[] | undefined : undefined;
  const dishes = tool.name === "get_menu" ? tool.result?.dishes as Dish[] | undefined : undefined;
  const count = restaurants?.length ?? dishes?.length ?? 0;
  if (!count) return null;

  const heading = restaurants
    ? `${typeof tool.args?.cuisine === "string" ? tool.args.cuisine + " " : ""}restaurants`
    : `Menu · ${count} dishes`;
  return (
    <div className="space-y-2">
      <h3 className="pt-1 text-[13px] font-bold tracking-tight capitalize">{heading}</h3>
      <div className="divide-y divide-border @min-[42rem]:grid @min-[42rem]:grid-cols-2 @min-[42rem]:gap-x-8 @min-[42rem]:divide-y-0 [&>article]:border-b [&>article]:border-border">
        {restaurants?.slice(0, expanded ? count : 4).map((row, index) => (
          <motion.div key={row.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.2, ease: "easeOut" }}>
            <RestaurantCard row={row} busy={busy} onSend={onSend} />
          </motion.div>
        ))}
        {dishes?.slice(0, expanded ? count : 6).map((row, index) => (
          <motion.div key={row.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.2, ease: "easeOut" }}>
            <DishCard row={row} busy={busy} onSend={onSend} />
          </motion.div>
        ))}
      </div>
      {count > 4 && <Button size="sm" variant="ghost" className="h-8 rounded-lg px-1 text-primary" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : `Show all ${count}`}</Button>}
    </div>
  );
}

export function ToolActivity({ tool, busy, running, onSend }: { tool: Tool; busy: boolean; running: boolean; onSend: Send }) {
  const [label, Icon] = activities[tool.name as keyof typeof activities] ?? [tool.name, Utensils];
  const rawError = typeof tool.result?.error === "string" ? tool.result.error : !tool.result && !running ? "No result received." : undefined;
  const error = rawError?.replace(/^Error executing tool \w+: /, "");
  const Status = error ? AlertCircle : tool.result ? Check : LoaderCircle;
  const args = Object.entries(tool.args ?? {})
    .filter(([key]) => !["limit", "restaurant_id", "dish_id", "item_id", "address_id", "qty", "sort"].includes(key))
    .map(([key, value]) => {
    if (key === "veg") return value ? (tool.name === "search_restaurants" ? "Veg options" : "Veg only") : "Veg filter off";
    if (key === "rating") return `${value}+ stars`;
    if (key === "max_delivery_mins") return `Within ${value} min`;
    return String(value).replaceAll("_", " ");
  }).filter(Boolean).join(" · ");

  return (
    <div className="space-y-2">
      <details className="group rounded-lg border border-dashed border-border bg-white text-[12px]">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-2.5 py-1.5 [&::-webkit-details-marker]:hidden">
          <Icon size={14} className="shrink-0 text-muted-foreground" aria-hidden />
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 font-medium">{label}</span>
            {args && <span className="truncate text-xs text-muted-foreground">{args}</span>}
          </span>
          <Status size={14} className={error ? "shrink-0 text-destructive" : tool.result ? "shrink-0 text-rating" : "shrink-0 text-primary motion-safe:animate-spin"}
            role="img" aria-label={error ? "Failed" : tool.result ? "Complete" : "Running"} />
          <ChevronDown size={14} className="shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" aria-hidden />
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
