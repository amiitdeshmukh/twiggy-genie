"use client";

import { ArrowRight, LoaderCircle, Tag } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { OrderDialog } from "@/components/ui/order-dialog";
import { ApiError, billingRows, orderId, rupees, type Address, type Cart } from "@/lib/api";
import { streamChat } from "@/lib/chat";
import { callTool } from "@/lib/mcp";

export function Checkout({ cart, token, onExpired, onClose, onPlaced, onCheckOrders }: {
  cart: Cart; token: string; onExpired: () => void; onClose: () => void;
  onPlaced: (id: string) => void; onCheckOrders: () => void;
}) {
  const [addresses, setAddresses] = useState<Address[]>();
  const [addressError, setAddressError] = useState("");
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState("");
  const [highTotal, setHighTotal] = useState<number>();
  const [phase, setPhase] = useState<"ready" | "placing" | "check">("ready");
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    callTool<{ addresses: Address[] }>(token, "list_addresses", {}, controller.signal, { retry: true })
      .then((result) => { if (!controller.signal.aborted) { setAddresses(result.addresses); setSelected((current) => current || result.addresses[0]?.id || ""); } })
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) onExpired();
        else setAddressError(error.message);
      });
    return () => controller.abort();
  }, [token, onExpired, reload]);

  useEffect(() => () => request.current?.abort(), []);

  async function place() {
    if (!selected || request.current || phase !== "ready") return;
    const controller = new AbortController();
    request.current = controller;
    setPhase("placing");
    setError("");
    const confirm = `Confirm place order to address ${selected}`;
    const message = highTotal === undefined ? confirm : `Confirm high-value place order to address ${selected}`;
    let attempted = false;
    let text = "";
    let total: number | undefined;
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(75_000)]);
      const history = highTotal === undefined ? [] : [{ role: "user" as const, content: confirm }];
      for await (const event of streamChat(message, history, token, signal)) {
        if (event.type === "text") text += event.delta;
        if (event.type === "error") throw new Error(event.message);
        if (event.type === "tool_call" && event.name === "place_order") attempted = true;
        if (event.type !== "tool_result") continue;
        if (event.name === "view_cart" && !event.result.error) total = (event.result as Cart).totals.total;
        if (event.name === "place_order" && !event.result.error) {
          const id = orderId(event.result.id);
          if (id) {
            onPlaced(id);
            return;
          }
        }
      }
      if (!attempted && total !== undefined && total > 2000 && highTotal === undefined) {
        setHighTotal(total);
      } else {
        throw new Error(text || "Genie couldn’t place your order. Try again.");
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof ApiError && error.status === 401) onExpired();
      else if (attempted) setError("We couldn’t confirm your order. Check your last order before trying again.");
      else setError(error instanceof Error ? error.message : "Couldn’t place your order. Try again.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPhase(attempted ? "check" : "ready");
    }
  }

  const busy = phase === "placing";
  return (
    <OrderDialog title="Checkout" description="Choose a delivery address and review your total."
      pending={busy} onClose={onClose}>
      <form className="flex min-h-0 flex-col" onSubmit={(event) => { event.preventDefault(); void place(); }}>
        <div className="grid min-h-0 gap-4 overflow-y-auto overscroll-contain p-4 text-[13px] [overflow-wrap:anywhere] sm:grid-cols-2">
          <fieldset className="min-w-0 space-y-2" disabled={phase !== "ready"}>
            <legend className="mb-2 font-semibold">Delivery address</legend>
            {addresses?.length === 0 && <p className="text-muted-foreground">You have no saved delivery addresses.</p>}
            {!addresses && !addressError && <p role="status" className="flex items-center gap-2 text-muted-foreground">
              <LoaderCircle size={16} className="text-primary motion-safe:animate-spin" /> Loading addresses…
            </p>}
            {addressError && (
              <div className="space-y-2">
                <p role="alert" className="text-destructive">{addressError}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => { setAddressError(""); setReload(reload + 1); }}>Retry</Button>
              </div>
            )}
            {addresses?.map((address) => (
              <label key={address.id}
                className="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-2.5 has-[:checked]:border-primary has-[:checked]:bg-accent/55 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <span className="block text-[13px] font-semibold">{address.label}</span>
                  <span className="block text-muted-foreground">{address.line}</span>
                  <span className="block text-muted-foreground">{address.city} {address.pincode}</span>
                </span>
                <input type="radio" name="delivery-address" value={address.id} checked={selected === address.id}
                  className="mt-0.5 size-4 shrink-0 accent-primary" onChange={() => {
                    setSelected(address.id);
                    setHighTotal(undefined);
                    setError("");
                  }} />
              </label>
            ))}
          </fieldset>

          <section aria-label="Order summary">
            <h3 className="mb-2 font-semibold">Order summary</h3>
            <div className="border-t border-border pt-2 tabular-nums">
              <p className="font-semibold">{cart.restaurant_name}</p>
              <ul className="mt-1.5 space-y-1">
                {cart.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3 text-muted-foreground">
                    <span>{item.qty} × {item.name}</span><span>{rupees(item.line_total)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-2 space-y-1 border-t border-border pt-2">
                {billingRows(cart.totals).map(([label, amount]) => (
                  <div key={label} className={`flex justify-between gap-2 ${amount < 0 ? "text-rating" : "text-muted-foreground"}`}>
                    <dt>{label === "Subtotal" ? "Item total" : label}</dt><dd>{rupees(amount)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-2 border-t border-border pt-2 text-sm font-bold">
                  <dt>Total</dt><dd>{rupees(highTotal ?? cart.totals.total)}</dd>
                </div>
              </dl>
              {cart.coupon && <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-rating">
                <Tag size={14} aria-hidden /> {cart.coupon} applied
              </p>}
            </div>
          </section>
        </div>
        <footer className="shrink-0 space-y-2 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-[13px]">
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {highTotal !== undefined && !error && <p role="status" className="text-muted-foreground">
            Orders over ₹2,000 need a second confirmation.
          </p>}
          {phase === "check" ? (
            <Button type="button" className="w-full" onClick={onCheckOrders}>Check my last order</Button>
          ) : (
            <Button type="submit" className="h-11 w-full justify-between font-semibold tabular-nums disabled:opacity-70" disabled={!selected || busy}>
              {busy ? "Placing order…" : `${highTotal === undefined ? "Place order" : "Confirm order"} · ${rupees(highTotal ?? cart.totals.total)}`}
              {busy ? <LoaderCircle className="motion-safe:animate-spin" /> : <ArrowRight />}
            </Button>
          )}
        </footer>
      </form>
    </OrderDialog>
  );
}
