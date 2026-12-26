"use client";

/* Checkout is its own screen. Placing the order is a direct MCP
   place_order call — never a chat prompt to the agent. */
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, billingRows, humanError, orderId, rupees, type Address, type Cart, type Order } from "@/lib/api";
import { callTool } from "@/lib/mcp";

export function Checkout({ cart, token, onExpired, onClose, onPlaced, onCheckOrders }: {
  cart: Cart; token: string; onExpired: () => void; onClose: () => void;
  onPlaced: (id: string) => void; onCheckOrders: () => void;
}) {
  const [addresses, setAddresses] = useState<Address[]>();
  const [addressError, setAddressError] = useState("");
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState("");
  const [confirmHigh, setConfirmHigh] = useState(false);
  const [phase, setPhase] = useState<"ready" | "placing" | "check">("ready");
  const [error, setError] = useState("");
  const placing = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    callTool<{ addresses: Address[] }>(token, "list_addresses", {}, controller.signal, { retry: true })
      .then((result) => {
        if (controller.signal.aborted) return;
        setAddresses(result.addresses);
        setSelected((current) => current || result.addresses[0]?.id || "");
      })
      .catch((err: Error) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) onExpired();
        else setAddressError(humanError(err, "Couldn't load your addresses."));
      });
    return () => controller.abort();
  }, [token, onExpired, reload]);

  async function place() {
    if (!selected || placing.current || phase !== "ready") return;
    if (cart.totals.total > 2000 && !confirmHigh) { setConfirmHigh(true); return; }
    placing.current = true;
    setPhase("placing");
    setError("");
    try {
      const preview = await callTool<{ confirmation_id: string }>(token, "preview_order", { address_id: selected });
      const order = await callTool<Order>(token, "place_order", {
        confirmation_id: preview.confirmation_id,
        confirm_high_value: confirmHigh,
      });
      const id = orderId(order.id);
      if (!id) throw new Error("Order placed, but we couldn't read its number. Check Orders.");
      onPlaced(id);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { onExpired(); return; }
      const message = humanError(err, "Couldn't place your order. Try again.");
      // A network failure may still have placed the order — don't invite a double order.
      if (/couldn.t reach|unavailable|network/i.test(message)) {
        setError("We couldn't confirm your order. Check Orders before trying again.");
        setPhase("check");
      } else {
        setError(message);
        setPhase("ready");
      }
    } finally {
      placing.current = false;
    }
  }

  const busy = phase === "placing";
  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-4 pt-1">
      <button type="button" onClick={onClose} disabled={busy}
        className="flex w-fit items-center gap-2 py-2 text-title font-bold tracking-tight">
        <ArrowLeft size={20} aria-hidden /> Checkout
      </button>

      <form className="mt-2 flex flex-1 flex-col" onSubmit={(event) => { event.preventDefault(); void place(); }}>
        <fieldset disabled={phase !== "ready"}>
          <legend className="text-[14px] font-bold">Delivery address</legend>
          <div className="mt-2 space-y-2">
            {addresses?.length === 0 && (
              <p className="text-[13.5px] text-muted-foreground">You have no saved delivery addresses.</p>
            )}
            {!addresses && !addressError && (
              <p role="status" className="flex items-center gap-2 text-[13.5px] text-muted-foreground">
                <LoaderCircle size={16} className="text-primary motion-safe:animate-spin" aria-hidden />
                Loading addresses…
              </p>
            )}
            {addressError && (
              <div>
                <p role="alert" className="text-[13.5px] text-destructive">{addressError}</p>
                <Button type="button" variant="outline" size="sm" className="mt-2 rounded-full"
                  onClick={() => { setAddressError(""); setReload(reload + 1); }}>Retry</Button>
              </div>
            )}
            {addresses?.map((address) => (
              <label key={address.id}
                className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3 has-[:checked]:border-primary has-[:checked]:bg-accent/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-bold">{address.label}</span>
                  <span className="mt-0.5 block text-[13.5px] text-muted-foreground">
                    {address.line}, {address.city} {address.pincode}
                  </span>
                </span>
                <input type="radio" name="delivery-address" value={address.id}
                  checked={selected === address.id}
                  className="mt-1 size-4 shrink-0 accent-primary"
                  onChange={() => { setSelected(address.id); setConfirmHigh(false); setError(""); }} />
              </label>
            ))}
          </div>
        </fieldset>

        <section aria-label="Order summary" className="mt-5 mb-4">
          <h2 className="text-[14px] font-bold">{cart.restaurant_name}</h2>
          <ul className="mt-2.5 space-y-1.5 text-[14px] tabular-nums">
            {cart.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3">
                <span>{item.qty} × {item.name}</span><span>{rupees(item.line_total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-[14px] tabular-nums">
            {billingRows(cart.totals).map(([label, amount]) => (
              <div key={label} className={`flex justify-between ${amount < 0 ? "text-rating" : "text-muted-foreground"}`}>
                <dt>{label === "Subtotal" ? "Item total" : label}</dt>
                <dd>{label === "Delivery" && amount === 0 ? "Free" : rupees(amount)}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-3 text-[16px] font-bold">
              <dt>Total</dt><dd>{rupees(cart.totals.total)}</dd>
            </div>
          </dl>
          {cart.coupon && (
            <p className="mt-2 text-[13px] font-semibold text-rating">{cart.coupon} applied</p>
          )}
        </section>

        <div className="sticky bottom-0 -mx-4 mt-auto bg-background px-4 py-3">
        {error && <p role="alert" className="mb-2 rounded-xl bg-accent px-3.5 py-2.5 text-[13.5px] font-medium text-destructive">{error}</p>}
        {confirmHigh && !error && (
          <p role="status" className="mb-2 text-[13.5px] text-muted-foreground">
            Orders over ₹2,000 need a second confirmation.
          </p>
        )}
        {phase === "check" ? (
          <Button type="button" className="h-12 w-full rounded-xl text-[15px] font-bold" onClick={onCheckOrders}>
            Check my orders
          </Button>
        ) : (
          <Button type="submit" disabled={!selected || busy}
            className="flex h-12 w-full items-center justify-between rounded-xl px-5 text-[15px] font-bold tabular-nums disabled:opacity-70">
            <span>{busy ? "Placing order…" : confirmHigh ? "Confirm order" : "Place order"}</span>
            <span className="flex items-center gap-1.5">
              {rupees(cart.totals.total)}
              {busy
                ? <LoaderCircle className="motion-safe:animate-spin" aria-hidden />
                : <ArrowRight aria-hidden />}
            </span>
          </Button>
        )}
        </div>
      </form>
    </div>
  );
}
