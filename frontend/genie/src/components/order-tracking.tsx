"use client";

import { CheckCircle2, ChefHat, ClipboardCheck, Clock3, LoaderCircle, MapPin, PartyPopper, ShoppingBag, Truck } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { OrderDialog } from "@/components/ui/order-dialog";
import { api, ApiError, rupees, type Order, type Tracking } from "@/lib/api";
import { callTool } from "@/lib/mcp";

const stages = [
  ["PLACED", "Order placed", ShoppingBag],
  ["CONFIRMED", "Confirmed", ClipboardCheck],
  ["PREPARING", "Preparing", ChefHat],
  ["OUT_FOR_DELIVERY", "Out for delivery", Truck],
  ["DELIVERED", "Delivered", CheckCircle2],
] as const;
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });

export function OrderTracking({ id, placed, token, onExpired, onClose }: {
  id?: string; placed?: boolean; token: string; onExpired: () => void; onClose: () => void;
}) {
  const [order, setOrder] = useState<Order | null>();
  const [tracking, setTracking] = useState<Tracking>();
  const [loadError, setLoadError] = useState("");
  const [pollError, setPollError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const read = id ? api<Order>(`/orders/${id}`, options, token)
      : api<{ orders: Order[] }>("/orders", options, token).then(({ orders }) => orders[0] ?? null);
    read.then((order) => { if (!controller.signal.aborted) setOrder(order); })
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) onExpired();
        else setLoadError(error.message);
      });
    return () => controller.abort();
  }, [id, token, onExpired, reload]);

  useEffect(() => {
    if (!order) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function poll(orderId: string) {
      try {
        const next = await callTool<Tracking>(token, "track_order", { order_id: orderId }, controller.signal);
        if (controller.signal.aborted) return;
        setTracking(next);
        setPollError("");
        if (next.status === "DELIVERED") return;
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) return onExpired();
        setPollError("Live status couldn’t refresh. Retrying in a moment.");
      }
      timer = setTimeout(() => void poll(orderId), 5000);
    }

    void poll(order.id);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [order, token, onExpired]);

  const status = tracking?.status ?? "PLACED";
  const current = stages.findIndex(([key]) => key === status);
  const delivered = status === "DELIVERED";
  const eta = tracking?.eta_mins ?? order?.eta_mins ?? 0;

  return (
    <OrderDialog title={placed ? "Order placed" : "Track your order"}
      description={order ? `Order #${order.id}` : id ? `Order #${id}` : "Your most recent order"}
      icon={placed ? <PartyPopper size={21} aria-hidden /> : <Truck size={21} aria-hidden />} onClose={onClose}>
      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-5 sm:px-7">
        {loadError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{loadError}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => { setLoadError(""); setReload(reload + 1); }}>Retry</Button>
          </div>
        ) : order === undefined ? (
          <p role="status" className="flex items-center gap-2 text-sm">
            <LoaderCircle size={16} className="text-primary motion-safe:animate-spin" /> Finding your order…
          </p>
        ) : order === null ? (
          <p className="rounded-xl bg-muted p-4 text-sm">Your orders will appear here after checkout.</p>
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-2xl bg-accent px-3.5 py-3" role="status">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-primary">
                {delivered ? <CheckCircle2 size={20} aria-hidden /> : <Clock3 size={20} aria-hidden />}
              </span>
              <div>
                <p className="font-semibold leading-tight text-accent-foreground">
                  {delivered ? "Delivered" : eta > 0 ? `Estimated arrival in ${eta} min` : "Due any minute"}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">{order.restaurant_name}</p>
              </div>
            </div>

            <ol aria-label="Delivery timeline">
              {stages.map(([key, label, Icon], index) => {
                const active = index === current && !delivered;
                const reached = index <= current;
                const at = tracking?.timeline.find((entry) => entry.status === key)?.at ?? (index === 0 ? order.placed_at : null);
                return (
                  <li key={key} aria-current={index === current ? "step" : undefined}
                    className={`relative flex min-h-9 items-start gap-3 pb-2 last:pb-0 ${reached ? "text-primary" : "text-muted-foreground"}`}>
                    {index < stages.length - 1 && <span aria-hidden className={`absolute inset-y-0 left-[13px] w-px ${index < current ? "bg-primary/45" : "bg-border"}`} />}
                    <span className={`relative grid size-7 shrink-0 place-items-center rounded-full ${reached ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                      {active && <span className="absolute inset-0 rounded-full ring-2 ring-primary/60 motion-safe:animate-pulse" />}
                      <Icon size={14} aria-hidden />
                    </span>
                    <span className="flex-1 pt-1 text-sm font-medium">{label}</span>
                    {at !== null && <time dateTime={new Date(at * 1000).toISOString()} className="pt-1 text-xs tabular-nums text-muted-foreground">
                      {time.format(at * 1000)}
                    </time>}
                  </li>
                );
              })}
            </ol>
            {pollError && <p role="status" className="text-sm text-destructive">{pollError}</p>}

            <section aria-label="Order details" className="rounded-xl border border-border bg-background px-3.5 py-3 text-sm">
              <ul className="space-y-1.5">
                {order.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3 text-muted-foreground">
                    <span>{item.qty} × {item.name}</span><span className="tabular-nums">{rupees(item.line_total)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex justify-between gap-2 font-semibold">
                <span>Total</span><span className="tabular-nums">{rupees(order.totals.total)}</span>
              </p>
              <div className="mt-2.5 flex items-start gap-2 border-t border-border pt-2.5 text-muted-foreground">
                <MapPin size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                <p><span className="font-medium text-foreground">{order.address.label} · </span>
                  {order.address.line}, {order.address.city} {order.address.pincode}</p>
              </div>
            </section>
          </>
        )}
      </div>
      <footer className="shrink-0 border-t border-border bg-card px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7">
        <Button className="w-full" onClick={onClose}>Back to Genie</Button>
      </footer>
    </OrderDialog>
  );
}
