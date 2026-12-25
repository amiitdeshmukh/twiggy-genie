"use client";

/* Cart is its own screen: items, one quiet coupon row, receipt, one CTA.
   Every tap is a direct MCP call. */
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { DietMark } from "@/components/diet-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, billingRows, humanError, rupees, type Cart } from "@/lib/api";
import { callTool } from "@/lib/mcp";

type CartAction = "update_cart_item" | "remove_from_cart" | "apply_coupon";

export function CartScreen({ token, cart, loading, onExpired, onCart, onCheckout, onBrowse }: {
  token: string; cart: Cart | null; loading: boolean;
  onExpired: () => void; onCart: (cart: Cart) => void;
  onCheckout: (cart: Cart) => void; onBrowse: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const inFlight = useRef(false);

  async function change(name: CartAction, args: Record<string, unknown>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await callTool<Cart>(token, name, args);
      if (name === "apply_coupon") setCode("");
      onCart(next);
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
    <div className="mx-auto w-full max-w-2xl px-4 pt-5 pb-6">
      <h1 className="text-[26px] font-bold tracking-tight">Your cart</h1>
      {cart?.restaurant_name && count > 0 && (
        <p className="mt-1 text-[13.5px] text-muted-foreground">From {cart.restaurant_name}</p>
      )}

      {loading && !cart && (
        <div role="status" aria-label="Loading cart" className="mt-6 space-y-3">
          {[0, 1].map((row) => <div key={row} className="skeleton-row h-14 rounded-2xl bg-muted" />)}
        </div>
      )}
      {error && <p role="alert" className="mt-4 rounded-xl bg-accent px-3.5 py-2.5 text-[13.5px] font-medium text-destructive">{error}</p>}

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
        <div aria-busy={busy}>
          <ul className="mt-2">
            {cart.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-4">
                <DietMark type={item.veg_type} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold [overflow-wrap:anywhere]">{item.name}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">
                    {rupees(item.price ?? item.line_total / item.qty)} each
                  </p>
                </div>
                <div className="flex h-9 items-center rounded-full border border-border bg-white">
                  <button type="button" aria-label={`Decrease ${item.name} quantity`} disabled={busy}
                    className="grid size-9 place-items-center rounded-full text-[#15803d]"
                    onClick={() => void change("update_cart_item", { item_id: item.id, qty: item.qty - 1 })}>
                    <Minus size={15} strokeWidth={3} aria-hidden />
                  </button>
                  <span className="min-w-5 text-center text-[13.5px] font-bold tabular-nums">{item.qty}</span>
                  <button type="button" aria-label={`Increase ${item.name} quantity`} disabled={busy}
                    className="grid size-9 place-items-center rounded-full text-[#15803d]"
                    onClick={() => void change("update_cart_item", { item_id: item.id, qty: item.qty + 1 })}>
                    <Plus size={15} strokeWidth={3} aria-hidden />
                  </button>
                </div>
                <span className="w-16 shrink-0 text-right text-[14.5px] font-bold tabular-nums">
                  {rupees(item.line_total)}
                </span>
                <button type="button" aria-label={`Remove ${item.name}`} disabled={busy}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground"
                  onClick={() => void change("remove_from_cart", { item_id: item.id })}>
                  <Trash2 size={15} aria-hidden />
                </button>
              </li>
            ))}
          </ul>

          <p className="text-[13px] font-medium">
            {cart.totals.delivery_fee === 0
              ? <span className="text-[#15803d]">Free delivery</span>
              : <>Add {rupees(remaining)} more for free delivery</>}
          </p>

          <form className="mt-5" onSubmit={(event) => {
            event.preventDefault();
            if (code.trim()) void change("apply_coupon", { code: code.trim() });
          }}>
            <div className="flex items-center gap-2">
              <Input className="h-11 flex-1 rounded-full px-4 shadow-none" aria-label="Coupon code"
                placeholder="Coupon code" value={code} onChange={(event) => setCode(event.target.value)} />
              <Button type="submit" variant="outline" className="h-11 rounded-full px-5 font-semibold shadow-none"
                disabled={busy || !code.trim()}>Apply</Button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {["TWIGGY50", "FREEDEL", "FIRSTORDER"].map((coupon) => (
                <button key={coupon} type="button" disabled={busy}
                  className="rounded-full bg-muted px-3 py-1.5 text-[12px] font-bold text-primary"
                  onClick={() => void change("apply_coupon", { code: coupon })}>{coupon}</button>
              ))}
            </div>
            {cart.coupon && (
              <p className="mt-2.5 text-[13px] font-semibold text-[#15803d]" role="status">
                {cart.coupon} applied
              </p>
            )}
          </form>

          <dl className="mt-6 space-y-1.5 text-[14px] tabular-nums">
            {billingRows(cart.totals).map(([label, amount]) => (
              <div key={label} className={`flex justify-between ${amount < 0 ? "text-[#15803d]" : "text-muted-foreground"}`}>
                <dt>{label === "Subtotal" ? "Item total" : label}</dt><dd>{rupees(amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-3 text-[16px] font-bold">
              <dt>To pay</dt><dd>{rupees(cart.totals.total)}</dd>
            </div>
          </dl>
          {cart.totals.discount > 0 && (
            <p className="mt-1.5 text-[13.5px] font-semibold text-[#15803d]">
              You save {rupees(cart.totals.discount)}
            </p>
          )}
          <Button className="mt-6 h-12 w-full rounded-full text-[15px] font-bold tabular-nums" disabled={busy}
            onClick={() => onCheckout(cart)}>
            Checkout · {rupees(cart.totals.total)}
          </Button>
        </div>
      )}
    </div>
  );
}
