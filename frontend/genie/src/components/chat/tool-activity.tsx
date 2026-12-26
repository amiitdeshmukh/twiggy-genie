"use client";

/* One subtle line per Genie turn: what MCP did, in human words.
   Expandable details are human key-value rows — never raw JSON.
   The small mono label keeps the exact tool name visible for evaluators. */
import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { DishGroupRow, groupDishes } from "@/components/food/dish-group";
import { RestaurantCard, type Dish, type DishActions, type Restaurant } from "@/components/food/food-card";
import { Button } from "@/components/ui/button";
import { rupees } from "@/lib/api";
import type { Tool } from "@/lib/chat";

type Row = [string, string];
const money = (value: unknown) => typeof value === "number" ? rupees(value) : String(value ?? "");
const count = (value: unknown) => Array.isArray(value) ? value.length : 0;

function cartSummary(result: Record<string, unknown> | undefined) {
  const items = result?.items as { qty: number }[] | undefined;
  const totals = result?.totals as { total?: number } | undefined;
  if (!items) return "";
  const n = items.reduce((sum, item) => sum + item.qty, 0);
  return `${n} ${n === 1 ? "item" : "items"}${totals?.total !== undefined ? ` · ${rupees(totals.total)}` : ""}`;
}

const SUMMARIES: Record<string, (args: Record<string, unknown>, result?: Record<string, unknown>) => string> = {
  search_restaurants: (args, result) => {
    const what = typeof args.cuisine === "string" ? args.cuisine
      : typeof args.q === "string" && args.q ? args.q : "restaurants";
    return result ? `Searched ${what} · ${count(result.restaurants)} places` : `Searching ${what}…`;
  },
  get_menu: (_, result) => result ? `Read the menu · ${count(result.dishes)} dishes` : "Reading the menu…",
  add_to_cart: (_, result) => result ? `Added to cart · ${cartSummary(result)}` : "Adding to cart…",
  view_cart: (_, result) => result ? `Checked cart · ${cartSummary(result) || "empty"}` : "Checking cart…",
  update_cart_item: (_, result) => result ? `Updated cart · ${cartSummary(result)}` : "Updating cart…",
  remove_from_cart: (_, result) => result ? `Removed from cart · ${cartSummary(result) || "empty"}` : "Removing…",
  apply_coupon: (args, result) => result ? `Applied ${String(args.code ?? "coupon")} · ${cartSummary(result)}` : "Applying coupon…",
  list_addresses: (_, result) => result ? `Found ${count(result.addresses)} saved addresses` : "Finding addresses…",
  preview_order: (_, result) => result ? `Previewed order · ${cartSummary(result)}` : "Previewing order…",
  place_order: (_, result) => result ? "Order placed" : "Placing order…",
  cancel_order: (_, result) => result ? "Order cancelled" : "Cancelling order…",
  track_order: (_, result) => {
    const status = typeof result?.status === "string" ? result.status.toLowerCase().replaceAll("_", " ") : "";
    return result ? `Order status · ${status}` : "Checking order…";
  },
};

function summary(tool: Tool): string {
  if (tool.result?.error) return "That didn't work";
  const format = SUMMARIES[tool.name];
  return format ? format(tool.args ?? {}, tool.result) : "Working…";
}

function detailRows(tool: Tool): Row[] {
  const args = tool.args ?? {};
  const result = tool.result ?? {};
  const rows: Row[] = [];
  const add = (label: string, value: unknown) => {
    if (value !== undefined && value !== null && value !== "") rows.push([label, String(value)]);
  };
  if (typeof args.cuisine === "string") add("Cuisine", args.cuisine);
  if (typeof args.q === "string" && args.q) add("Search", args.q);
  if (args.veg) add("Diet", "Veg");
  if (typeof args.rating === "number") add("Minimum rating", `${args.rating}★`);
  if (typeof args.max_delivery_mins === "number") add("Delivery within", `${args.max_delivery_mins} min`);
  if (typeof args.code === "string") add("Coupon", args.code);
  if (typeof args.qty === "number") add("Quantity", args.qty);

  const restaurants = result.restaurants as Restaurant[] | undefined;
  if (restaurants?.length) add("Places", restaurants.slice(0, 5).map((row) => row.name).join(", "));
  const dishes = result.dishes as Dish[] | undefined;
  if (dishes?.length) add("Dishes", dishes.slice(0, 5).map((row) => `${row.name} ${rupees(row.price)}`).join(", "));
  const items = result.items as { name: string; price?: number; qty: number; line_total: number }[] | undefined;
  if (items) {
    if (typeof result.restaurant_name === "string") add("Restaurant", result.restaurant_name);
    for (const item of items) {
      add(item.name, `${item.qty} × ${money(item.price ?? item.line_total / item.qty)} = ${rupees(item.line_total)}`);
    }
    if (!items.length) add("Cart", "Empty");
  }
  const totals = result.totals as Record<string, number> | undefined;
  if (totals) {
    if (totals.discount) add("Discount", `−${rupees(totals.discount)}`);
    add("Delivery", totals.delivery_fee ? rupees(totals.delivery_fee) : "Free");
    add("To pay", rupees(totals.total));
  }
  if (typeof result.coupon === "string") add("Coupon applied", result.coupon);
  const addresses = result.addresses as { label: string; city: string }[] | undefined;
  if (addresses?.length) add("Addresses", addresses.map((a) => `${a.label}, ${a.city}`).join(" · "));
  if (typeof result.status === "string") add("Status", result.status.toLowerCase().replaceAll("_", " "));
  if (typeof result.eta_mins === "number") add("Arriving in", `~${result.eta_mins} min`);
  if (typeof result.error === "string") {
    add("Problem", result.error.replace(/^Error executing tool \w+: /, ""));
  }
  return rows;
}

function Catalog({ tool, actions, onOpen }: {
  tool: Tool; actions: DishActions; onOpen: (row: Restaurant) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const restaurants = tool.name === "search_restaurants" ? tool.result?.restaurants as Restaurant[] | undefined : undefined;
  const dishes = tool.name === "get_menu" ? tool.result?.dishes as Dish[] | undefined : undefined;
  const groups = dishes && groupDishes(dishes);
  const total = restaurants?.length ?? groups?.length ?? 0;
  if (!total) return null;
  const shown = expanded ? total : 3;
  return (
    <div>
      <div className="@min-[42rem]:grid @min-[42rem]:grid-cols-2 @min-[42rem]:gap-x-10">
        {restaurants?.slice(0, shown).map((row, index) => (
          <motion.div key={row.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.2, ease: "easeOut" }}>
            <RestaurantCard row={row} onOpen={onOpen} />
          </motion.div>
        ))}
        {groups?.slice(0, shown).map((group, index) => (
          <motion.div key={group.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.2, ease: "easeOut" }}>
            <DishGroupRow group={group} actions={actions} />
          </motion.div>
        ))}
      </div>
      {total > 3 && (
        <Button size="sm" variant="ghost" className="h-8 rounded-lg px-1 text-primary" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer" : `Show all ${total}`}</Button>
      )}
    </div>
  );
}

/* All tools from one turn collapse into a single quiet line. */
export function TurnTools({ tools, running, actions, onOpen }: {
  tools: Tool[]; running: boolean; actions: DishActions; onOpen: (row: Restaurant) => void;
}) {
  if (!tools.length) return null;
  const done = tools.every((tool) => tool.result !== undefined);
  const line = tools.map(summary).join("  ·  ");
  return (
    <div className="space-y-1">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 py-1 text-[12.5px] text-muted-foreground [&::-webkit-details-marker]:hidden">
          {done
            ? <Check size={13} className="shrink-0 text-rating" aria-hidden />
            : <LoaderCircle size={13} className="shrink-0 text-primary motion-safe:animate-spin" aria-hidden />}
          <span className="min-w-0 flex-1 truncate">
            {line}<span className="text-muted-foreground/70"> · via MCP</span>
          </span>
          <ChevronDown size={13} className="shrink-0 transition-transform duration-200 group-open:rotate-180" aria-hidden />
        </summary>
        <div className="space-y-3 py-2 pl-5">
          {tools.map((tool, index) => (
            <div key={index}>
              <p className="font-mono text-[11px] text-muted-foreground">{tool.name}</p>
              <dl className="mt-1 space-y-0.5 text-[12.5px]">
                {detailRows(tool).map(([label, value]) => (
                  <div key={label} className="flex gap-3">
                    <dt className="w-28 shrink-0 text-muted-foreground">{label}</dt>
                    <dd className="min-w-0 [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                ))}
                {!detailRows(tool).length && <p className="text-muted-foreground">Done.</p>}
              </dl>
            </div>
          ))}
        </div>
      </details>
      {tools.map((tool, index) => (
        <Catalog key={index} tool={tool} actions={actions} onOpen={onOpen} />
      ))}
      {running && <span className="sr-only">Genie is working</span>}
    </div>
  );
}
