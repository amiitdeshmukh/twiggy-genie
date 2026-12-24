"use client";

import { ChevronUp, Minus, Plus, RefreshCw, ShoppingBag, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { DietMark } from "@/components/diet-mark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, billingRows, rupees, type Cart } from "@/lib/api";
import { callTool } from "@/lib/mcp";

const freeDelivery = 499;

type CartState = { cart?: Cart; error?: string };
type CartAction = "view_cart" | "update_cart_item" | "remove_from_cart" | "apply_coupon";

/* MCP tool errors arrive as "Error executing tool apply_coupon: …" — never
   show that plumbing to a hungry human. */
function humanError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const clean = message.replace(/^Error executing tool \w+: /, "");
  if (/already used|already redeemed/i.test(clean)) {
    return "That coupon is already used on this account. Try another code.";
  }
  return clean || "Couldn’t update your cart. Try again.";
}

export function CartPanel({ token, onExpired, revision, onCheckout, onCountChange }: {
  token: string; onExpired: () => void; revision: number;
  onCheckout: (cart: Cart) => void; onCountChange?: (count: number) => void;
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
    callTool<Cart>(token, "view_cart", {}, controller.signal, { retry: true })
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
        error: humanError(error),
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
  // Bar appears only once the cart is known and non-empty — never a placeholder.
  const highlightBar = count > 0;
  useEffect(() => { onCountChange?.(count); }, [count, onCountChange]);
  useEffect(() => {
    const open = () => sheet.current?.showModal();
    window.addEventListener("twiggy:open-cart", open);
    return () => window.removeEventListener("twiggy:open-cart", open);
  }, []);
  const panel = (mobile: boolean) => (
    <>
      <div className="flex items-center gap-1 border-b border-border px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold tracking-tight">Your cart</h2>
          {cart?.restaurant_name && <p className="truncate text-[12.5px] text-muted-foreground">{cart.restaurant_name}</p>}
        </div>
        <Button variant="ghost" size="icon-sm" className="rounded-lg text-muted-foreground" aria-label="Refresh cart" title="Refresh cart" disabled={busy || loading}
          onClick={() => void change("view_cart")}><RefreshCw className={busy ? "motion-safe:animate-spin" : undefined} /></Button>
        {mobile && <Button variant="ghost" size="icon-sm" className="rounded-lg" aria-label="Close cart" onClick={() => sheet.current?.close()}><X /></Button>}
      </div>

      <div className="space-y-3 p-3" aria-busy={busy || loading}>
        {loading && <div role="status" aria-label="Loading cart" className="space-y-2 motion-safe:animate-pulse">
          <div className="h-7 rounded-lg bg-muted" />
          <div className="h-7 rounded-lg bg-muted" />
          <div className="h-3 w-1/2 rounded bg-muted" />
        </div>}
        {error && (
          <div className="space-y-2 rounded-xl bg-accent p-2">
            <p role="alert" className="text-[13px] font-medium text-destructive [overflow-wrap:anywhere]">{error}</p>
          </div>
        )}
        {cart && !count && (
          <div className="flex items-start gap-2 py-2 text-muted-foreground">
            <ShoppingBag size={16} className="mt-0.5" aria-hidden />
            <div>
              <p className="text-[13.5px] font-semibold text-foreground">Your cart is empty</p>
              <p className="text-[12.5px]">Dishes you add will appear here.</p>
              {mobile && <Button size="sm" className="mt-2.5 h-9 rounded-lg font-semibold"
                onClick={() => sheet.current?.close()}>Browse restaurants</Button>}
            </div>
          </div>
        )}
        {cart && !count && (
          <ul className="space-y-1.5 border-t border-dashed border-border pt-2.5 text-[12px]">
            {[["TWIGGY50", "50% off up to ₹100"], ["FREEDEL", "Free delivery"],
              ["FIRSTORDER", "₹75 off over ₹299"]].map(([code, text]) => (
              <li key={code} className="flex items-baseline gap-2">
                <strong className="font-extrabold text-primary">{code}</strong>
                <span className="text-muted-foreground">{text}</span>
              </li>
            ))}
          </ul>
        )}

        {cart && count > 0 && (
          <>
            <ul className="divide-y divide-border">
              {cart.items.map((item) => {
                const setQuantity = (qty: number) => void change("update_cart_item", { item_id: item.id, qty });
                return (
                  <li key={item.id} className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
                    <DietMark type={item.veg_type} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-medium [overflow-wrap:anywhere]">{item.name}</p>
                      <div className="mt-1 flex items-center gap-1">
                        <div className="flex h-7 items-center rounded-lg border border-border">
                          <Button variant="ghost" size="icon-sm" className="size-7 rounded-lg text-primary" aria-label={`Decrease ${item.name} quantity`}
                            disabled={busy || item.qty === 1} onClick={() => setQuantity(item.qty - 1)}><Minus /></Button>
                          <span className="min-w-5 text-center text-xs font-semibold tabular-nums">{item.qty}</span>
                          <Button variant="ghost" size="icon-sm" className="size-7 rounded-lg text-primary" aria-label={`Increase ${item.name} quantity`}
                            disabled={busy} onClick={() => setQuantity(item.qty + 1)}><Plus /></Button>
                        </div>
                        <Button variant="ghost" size="icon-sm" className="size-7 rounded-lg text-muted-foreground"
                          aria-label={`Remove ${item.name}`} disabled={busy}
                          onClick={() => void change("remove_from_cart", { item_id: item.id })}><Trash2 /></Button>
                      </div>
                    </div>
                    <span className="shrink-0 text-[13.5px] font-[650] tabular-nums">{rupees(item.line_total)}</span>
                  </li>
                );
              })}
            </ul>

            <div className="text-xs font-medium">
              {cart.totals.delivery_fee === 0 ? <p className="text-rating">Free delivery</p> : (
                <>
                  <p>Add {rupees(remaining)} more for free delivery</p>
                  <progress className="mt-1.5 block h-1 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
                    max={freeDelivery} value={cart.totals.subtotal} aria-label="Progress toward free delivery" />
                </>
              )}
            </div>

            <form className="space-y-2 border-t border-border pt-3" onSubmit={(event) => {
              event.preventDefault();
              if (code.trim()) void change("apply_coupon", { code: code.trim() });
            }}>
              <div className="flex items-center gap-2">
                <Input className="h-9 rounded-lg px-2 shadow-none md:text-[13px]" aria-label="Coupon code" placeholder="Coupon code" value={code} onChange={(event) => setCode(event.target.value)} />
                <Button type="submit" size="sm" variant="outline" className="rounded-lg bg-card shadow-none" disabled={busy || !code.trim()}>Apply</Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["TWIGGY50", "FREEDEL", "FIRSTORDER"].map((coupon) => (
                  <Button key={coupon} type="button" size="sm" variant="outline" disabled={busy}
                    className="h-7 rounded-lg bg-card px-2 text-[11px] font-semibold shadow-none"
                    onClick={() => void change("apply_coupon", { code: coupon })}>{coupon}</Button>
                ))}
              </div>
              {cart.coupon && <p className="text-xs font-medium text-rating" role="status">{cart.coupon} applied.</p>}
            </form>

            <dl className="divide-y divide-border border-t border-border text-[13px] tabular-nums">
              {billingRows(cart.totals).map(([label, amount]) => (
                <div key={label} className={`flex justify-between gap-2 py-1.5 ${amount < 0 ? "text-rating" : "text-muted-foreground"}`}>
                  <dt>{label === "Subtotal" ? "Item total" : label}</dt><dd>{rupees(amount)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-2 pt-2 text-[15px] font-bold">
                <dt>To pay</dt><dd>{rupees(cart.totals.total)}</dd>
              </div>
            </dl>
            {cart.totals.discount > 0 && <p className="-mt-2 text-[13px] font-semibold text-rating">You save {rupees(cart.totals.discount)}</p>}
            <Button className="h-11 w-full rounded-xl font-semibold tabular-nums" aria-haspopup="dialog" disabled={busy}
              onClick={() => {
                if (loadedRevision.current !== revision) return;
                sheet.current?.close();
                onCheckout(cart);
              }}>Checkout · {rupees(cart.totals.total)}</Button>
          </>
        )}
      </div>
    </>
  );

  return (
    <>
      <aside aria-label="Cart" className="hidden max-h-[calc(100dvh-5.5rem)] self-start overflow-y-auto rounded-xl border border-border bg-card lg:sticky lg:top-[4.5rem] lg:block">
        {panel(false)}
      </aside>
      <AnimatePresence initial={false}>
      {highlightBar && (
        <motion.div key="cart-bar" className="order-2 shrink-0 overflow-hidden bg-white px-3 lg:hidden"
          initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}>
          <div className="pt-1.5 pb-1.5">
          <Button aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}
            className="h-11 w-full justify-between rounded-[10px] bg-[#1c1917] px-4 font-bold text-white shadow-[0_4px_16px_rgba(28,25,23,0.25)] hover:bg-black">
            <motion.span key={count} className="tabular-nums" initial={{ scale: 1.12 }} animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 22 }}>
              {`${count} ${count === 1 ? "item" : "items"} · ${rupees(cart?.totals.total ?? 0)}`}
            </motion.span>
            <span className="flex items-center gap-1">View cart <ChevronUp /></span>
          </Button>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
      <dialog ref={sheet} aria-label="Your cart" className="cart-sheet fixed overflow-y-auto overscroll-contain rounded-t-2xl border border-border bg-card text-foreground lg:hidden"
        onClick={(event) => { if (event.target === event.currentTarget) sheet.current?.close(); }}>
        {panel(true)}
      </dialog>
    </>
  );
}
