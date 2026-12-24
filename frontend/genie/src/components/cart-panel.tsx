"use client";

import { ChevronUp, Minus, Plus, RefreshCw, ShoppingBag, Tag, Trash2, Truck, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, billingRows, rupees, type Cart } from "@/lib/api";
import { callTool } from "@/lib/mcp";

const freeDelivery = 499;
const diets: Record<string, { label: string; color: string }> = {
  veg: { label: "Vegetarian", color: "text-green-700" },
  nonveg: { label: "Non-vegetarian", color: "text-red-700" },
  egg: { label: "Contains egg", color: "text-amber-700" },
};

type CartState = { cart?: Cart; error?: string };
type CartAction = "view_cart" | "update_cart_item" | "remove_from_cart" | "apply_coupon";

export function CartPanel({ token, onExpired, revision, onCheckout }: {
  token: string; onExpired: () => void; revision: number; onCheckout: (cart: Cart) => void;
}) {
  const [state, setState] = useState<CartState>({});
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const inFlight = useRef(false);
  const loadedRevision = useRef<number | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (busy || loadedRevision.current === revision) return;
    const controller = new AbortController();
    callTool<Cart>(token, "view_cart", {}, controller.signal)
      .then((cart) => {
        if (controller.signal.aborted) return;
        loadedRevision.current = revision;
        setState({ cart });
      })
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) onExpired();
        else {
          loadedRevision.current = revision;
          setState((previous) => ({ cart: previous.cart, error: error.message }));
        }
      });
    return () => controller.abort();
  }, [token, onExpired, revision, busy]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => { if (desktop.matches) sheet.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  async function change(name: CartAction, args?: Record<string, unknown>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setState((previous) => ({ cart: previous.cart }));
    try {
      const cart = await callTool<Cart>(token, name, args);
      if (name === "view_cart") loadedRevision.current = revision;
      if (name === "apply_coupon") setCode("");
      setState({ cart });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired();
      else setState((previous) => ({
        cart: previous.cart,
        error: error instanceof Error ? error.message : "Couldn’t update your cart. Try again.",
      }));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const { cart, error } = state;
  const loading = !cart && !error;
  const remaining = Math.max(0, freeDelivery - (cart?.totals.subtotal ?? 0));
  const count = cart?.items.reduce((total, item) => total + item.qty, 0) ?? 0;
  const panel = (
    <>
      <div className="flex items-center gap-3 border-b border-border px-5 py-4">
        <span className="grid size-9 place-items-center rounded-xl bg-accent text-primary"><ShoppingBag size={17} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold tracking-tight">Your cart</h2>
          {cart?.restaurant_name && <p className="truncate text-xs text-muted-foreground">{cart.restaurant_name}</p>}
        </div>
        <Button variant="outline" size="icon" aria-label="Refresh cart" title="Refresh cart" disabled={busy || loading}
          onClick={() => void change("view_cart")}><RefreshCw className={busy ? "motion-safe:animate-spin" : undefined} /></Button>
      </div>

      <div className="space-y-5 p-5" aria-busy={busy || loading}>
        {loading && <div role="status" aria-label="Loading cart" className="space-y-3 py-3 motion-safe:animate-pulse">
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-4 w-1/2 rounded-full bg-muted" />
        </div>}
        {error && (
          <div className="space-y-2 rounded-xl bg-[#fbece5] p-3">
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void change("view_cart")}>Retry</Button>
          </div>
        )}
        {cart && !count && (
          <div className="py-10 text-center">
            <div className="mx-auto mb-4 grid size-[5.5rem] place-items-center rounded-full border border-dashed border-[#e8c8af]">
              <div className="grid size-[4.25rem] place-items-center rounded-full bg-accent text-primary">
                <ShoppingBag size={29} strokeWidth={1.5} aria-hidden />
              </div>
            </div>
            <p className="font-semibold tracking-tight">Your cart is empty</p>
            <p className="mt-1 text-sm text-muted-foreground">Dishes you add will appear here.</p>
          </div>
        )}

        {cart && count > 0 && (
          <>
            <ul className="divide-y divide-border">
              {cart.items.map((item) => {
                const diet = diets[item.veg_type];
                const setQuantity = (qty: number) => void change("update_cart_item", { item_id: item.id, qty });
                return (
                  <li key={item.id} className="flex items-start gap-2.5 py-3 first:pt-0 last:pb-0">
                    {diet && <span role="img" aria-label={diet.label} title={diet.label}
                      className={`mt-0.5 grid size-3.5 shrink-0 place-items-center rounded-[3px] border ${diet.color}`}>
                      <span className="size-1.5 rounded-full bg-current" />
                    </span>}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm leading-tight font-medium">{item.name}</p>
                      <div className="mt-2 flex items-center gap-0.5">
                        <div className="flex items-center rounded-lg border border-border bg-background">
                          <Button variant="ghost" size="icon-sm" aria-label={`Decrease ${item.name} quantity`}
                            disabled={busy || item.qty === 1} onClick={() => setQuantity(item.qty - 1)}><Minus /></Button>
                          <span className="min-w-5 text-center text-xs font-semibold tabular-nums">{item.qty}</span>
                          <Button variant="ghost" size="icon-sm" aria-label={`Increase ${item.name} quantity`}
                            disabled={busy} onClick={() => setQuantity(item.qty + 1)}><Plus /></Button>
                        </div>
                        <Button variant="ghost" size="icon-sm" className="text-muted-foreground"
                          aria-label={`Remove ${item.name}`} disabled={busy}
                          onClick={() => void change("remove_from_cart", { item_id: item.id })}><Trash2 /></Button>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{rupees(item.line_total)}</span>
                  </li>
                );
              })}
            </ul>

            <div className="rounded-xl bg-muted p-3 text-xs font-medium">
              <p className="flex items-center gap-2"><Truck size={16} className="shrink-0 text-primary" aria-hidden />
                {cart.totals.delivery_fee === 0 ? "Free delivery unlocked" : `Add ${rupees(remaining)} for free delivery`}
              </p>
              <progress className="mt-2 block h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-[#e9d9cb] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
                max={freeDelivery} value={cart.totals.delivery_fee === 0 ? freeDelivery : freeDelivery - remaining}
                aria-label="Progress toward free delivery" />
            </div>

            <form className="flex items-center gap-2" onSubmit={(event) => {
              event.preventDefault();
              if (code.trim()) void change("apply_coupon", { code: code.trim() });
            }}>
              <Tag size={16} className="shrink-0 text-primary" aria-hidden />
              <Input aria-label="Coupon code" placeholder="Coupon code" value={code} onChange={(event) => setCode(event.target.value)} />
              <Button type="submit" variant="outline" disabled={busy || !code.trim()}>Apply</Button>
            </form>
            {cart.coupon && <p className="-mt-3 text-xs font-medium text-green-800" role="status">{cart.coupon} applied.</p>}

            <dl className="space-y-2 border-t border-border pt-4 text-sm tabular-nums">
              {billingRows(cart.totals).map(([label, amount]) => (
                <div key={label} className="flex justify-between gap-2 text-muted-foreground">
                  <dt>{label}</dt><dd>{rupees(amount)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-2 border-t border-border pt-3 text-base font-semibold">
                <dt>Total</dt><dd>{rupees(cart.totals.total)}</dd>
              </div>
            </dl>
          </>
        )}
        <Button className="w-full" aria-haspopup="dialog" disabled={busy || !count}
          onClick={() => {
            if (!cart || loadedRevision.current !== revision) return;
            sheet.current?.close();
            onCheckout(cart);
          }}>Checkout</Button>
      </div>
    </>
  );

  return (
    <>
      <aside aria-label="Cart" className="hidden self-start rounded-2xl border border-border bg-card shadow-card lg:sticky lg:top-5 lg:block">
        {panel}
      </aside>
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-card px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-card lg:hidden">
        <Button className="h-12 w-full justify-between rounded-xl px-4" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
          <span className="flex items-center gap-2"><ShoppingBag /> View cart{count > 0 && ` · ${count}`}</span>
          <span className="flex items-center gap-2 tabular-nums">{cart && rupees(cart.totals.total)} <ChevronUp /></span>
        </Button>
      </div>
      <dialog ref={sheet} aria-label="Your cart" className="cart-sheet fixed overflow-y-auto overscroll-contain rounded-t-2xl border border-border bg-card text-foreground lg:hidden"
        onClick={(event) => { if (event.target === event.currentTarget) sheet.current?.close(); }}>
        <div className="flex justify-end px-5 pt-3">
          <Button variant="ghost" size="icon" aria-label="Close cart" onClick={() => sheet.current?.close()}><X /></Button>
        </div>
        {panel}
      </dialog>
    </>
  );
}
