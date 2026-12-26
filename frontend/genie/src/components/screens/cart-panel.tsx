"use client";

/* Cart is its own screen: items, offers, receipt, one CTA.
   Every tap is a direct MCP call. */
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import { useRef, useState } from "react";
import { DietMark } from "@/components/food/diet-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, billingRows, humanError, rupees, type Address, type Cart } from "@/lib/api";
import { callTool } from "@/lib/mcp";

type CartAction = "update_cart_item" | "remove_from_cart" | "apply_coupon";

// The server enforces these rules; this only explains them and avoids wasting a one-time code.
const offers = [
  { code: "TWIGGY50", text: "50% off, up to ₹100", blocked: () => "" },
  { code: "FREEDEL", text: "Free delivery",
    blocked: (totals: Cart["totals"]) => totals.subtotal >= 499 ? "Delivery is already free" : "" },
  { code: "FIRSTORDER", text: "₹75 off above ₹299",
    blocked: (totals: Cart["totals"]) => totals.subtotal <= 299 ? `Add ${rupees(Math.floor(299 - totals.subtotal) + 1)} more to use this` : "" },
];

export function CartScreen({ token, cart, address, loading, onExpired, onCart, onCheckout, onBrowse }: {
  token: string; cart: Cart | null; address: Address | null | undefined; loading: boolean;
  onExpired: () => void; onCart: (cart: Cart) => void;
  onCheckout: (cart: Cart) => void; onBrowse: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  async function change(name: CartAction, args: Record<string, unknown>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      onCart(await callTool<Cart>(token, name, args));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else setError(humanError(err, "Couldn't update your cart. Try again."));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const count = cart?.items.reduce((total, item) => total + item.qty, 0) ?? 0;
  const remaining = Math.max(0, 499 - (cart?.totals.subtotal ?? 0));

  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-4 pt-2">
      <h1 className="text-title font-bold tracking-tight">Cart</h1>
      {cart?.restaurant_name && count > 0 && (
        <p className="text-[13px] text-muted-foreground">{cart.restaurant_name}</p>
      )}

      {loading && !cart && (
        <div role="status" aria-label="Loading cart" className="mt-4 space-y-3">
          {[0, 1].map((row) => <div key={row} className="skeleton-row h-14 rounded-xl bg-muted" />)}
        </div>
      )}
      {error && !count && <p role="alert" className="mt-3 rounded-xl bg-accent px-3.5 py-2.5 text-[13.5px] font-medium text-destructive">{error}</p>}

      {cart && count === 0 && (
        <div className="py-14 text-center">
          <ShoppingBag size={28} className="mx-auto text-muted-foreground" aria-hidden />
          <p className="mt-3 font-semibold">Your cart is empty</p>
          <p className="mt-1 text-[13.5px] text-muted-foreground">Dishes you add will appear here.</p>
          <Button className="mt-5 h-11 rounded-full px-6 font-semibold" onClick={onBrowse}>
            Browse restaurants
          </Button>
        </div>
      )}

      {cart && count > 0 && (
        <div aria-busy={busy} className="flex flex-1 flex-col">
          <ul className="mt-1 divide-y divide-border">
            {cart.items.map((item) => (
              <li key={item.id} className="flex items-center gap-2.5 py-3">
                <DietMark type={item.veg_type} />
                <div className="min-w-0 flex-1">
                  <p className="text-body leading-snug font-semibold [overflow-wrap:anywhere]">{item.name}</p>
                  <p className="text-[13px] font-bold tabular-nums">{rupees(item.line_total)}</p>
                </div>
                <div className="flex h-8 shrink-0 items-center rounded-md border border-primary/50 text-primary">
                  <button type="button" aria-label={`Decrease ${item.name} quantity`} disabled={busy}
                    className="grid size-8 place-items-center"
                    onClick={() => void (item.qty > 1
                      ? change("update_cart_item", { item_id: item.id, qty: item.qty - 1 })
                      : change("remove_from_cart", { item_id: item.id }))}>
                    <Minus size={15} strokeWidth={3} aria-hidden />
                  </button>
                  <span className="min-w-5 text-center text-[13.5px] font-extrabold tabular-nums">{item.qty}</span>
                  <button type="button" aria-label={`Increase ${item.name} quantity`} disabled={busy}
                    className="grid size-8 place-items-center"
                    onClick={() => void change("update_cart_item", { item_id: item.id, qty: item.qty + 1 })}>
                    <Plus size={15} strokeWidth={3} aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {remaining > 0 && cart.totals.delivery_fee > 0 && (
            <p className="rounded-lg bg-accent px-3 py-2 text-[12.5px] font-semibold text-accent-foreground">
              Add {rupees(remaining)} more for free delivery
            </p>
          )}

          <h2 className="mt-4 text-[14px] font-bold">Offers</h2>
          <ul className="mt-1 divide-y divide-border rounded-xl border border-border px-3">
            {offers.map(({ code, text, blocked }) => {
              const reason = blocked(cart.totals);
              const applied = cart.coupon === code;
              return (
                <li key={code} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold">{code}</p>
                    <p className="text-[12px] text-muted-foreground">{!applied && reason ? reason : text}</p>
                  </div>
                  {applied ? (
                    <span role="status" className="flex items-center gap-1 text-[13px] font-bold text-rating">
                      <Check size={14} strokeWidth={3} aria-hidden />Applied
                    </span>
                  ) : (
                    <button type="button" disabled={busy || !!reason} aria-label={`Apply ${code}`}
                      className="px-1 py-1.5 text-[13px] font-bold text-primary disabled:text-muted-foreground/50"
                      onClick={() => void change("apply_coupon", { code })}>Apply</button>
                  )}
                </li>
              );
            })}
          </ul>

          <form className="mt-2 flex gap-2" onSubmit={(event) => {
            event.preventDefault();
            const code = String(new FormData(event.currentTarget).get("code")).trim().toUpperCase();
            if (code) void change("apply_coupon", { code });
          }}>
            <Input name="code" aria-label="Coupon code" placeholder="Have a code?" autoComplete="off"
              className="h-10 min-w-0 flex-1 rounded-xl shadow-none" />
            <Button type="submit" variant="outline" className="h-10 rounded-xl px-5 font-bold shadow-none"
              disabled={busy}>Apply</Button>
          </form>

          <dl className="mt-4 space-y-1 text-[13.5px] tabular-nums">
            {billingRows(cart.totals).map(([label, amount]) => (
              <div key={label} className={`flex justify-between ${amount < 0 ? "text-rating" : "text-muted-foreground"}`}>
                <dt>{label === "Subtotal" ? "Item total" : label}</dt>
                <dd>{label === "Delivery" && amount === 0 ? "Free" : rupees(amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 text-[15px] font-bold">
              <dt>To pay</dt><dd>{rupees(cart.totals.total)}</dd>
            </div>
          </dl>

          <div className="sticky bottom-0 -mx-4 mt-auto bg-background px-4 pt-3 pb-3">
            {error && <p role="alert" className="mb-2 rounded-xl bg-accent px-3.5 py-2.5 text-[13.5px] font-medium text-destructive">{error}</p>}
            {address && (
              <p className="mb-2 truncate text-[12.5px] text-muted-foreground">
                Deliver to <span className="font-semibold text-foreground">{address.label}</span> · {address.line}, {address.city}
              </p>
            )}
            <Button className="h-12 w-full rounded-xl text-[15px] font-bold tabular-nums" disabled={busy}
              onClick={() => onCheckout(cart)}>
              Checkout · {rupees(cart.totals.total)}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
