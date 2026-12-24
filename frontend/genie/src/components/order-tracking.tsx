"use client";

import { LoaderCircle, MapPin } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { OrderDialog } from "@/components/ui/order-dialog";
import { api, ApiError, rupees, type Order, type Tracking } from "@/lib/api";
import { callTool } from "@/lib/mcp";

const stages = [
  ["PLACED", "Order placed"],
  ["CONFIRMED", "Confirmed"],
  ["PREPARING", "Preparing"],
  ["OUT_FOR_DELIVERY", "Out for delivery"],
  ["DELIVERED", "Delivered"],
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
    const options = { signal: controller.signal, retry: true };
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
    <OrderDialog title={order && tracking ? stages[current]?.[1] ?? "Track your order" : placed ? "Order placed" : "Track your order"}
      description={order ? `Order #${order.id}` : id ? `Order #${id}` : "Your most recent order"} onClose={onClose}>
      <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-4 text-[13px] [overflow-wrap:anywhere]">
        {loadError ? (
          <div className="space-y-2">
            <p role="alert" className="text-destructive">{loadError}</p>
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
            <div role="status">
              <p className="font-semibold">{order.restaurant_name}</p>
              <p className="text-muted-foreground">
                {!tracking ? "Checking delivery status…" : delivered ? "Delivery complete" : eta > 0 ? `Arriving in ~${eta} min` : "Awaiting delivery update"}
              </p>
            </div>

            <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
              <motion.div className="h-full rounded-full bg-primary"
                animate={{ width: `${Math.max(0, current) / (stages.length - 1) * 100}%` }}
                transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }} />
            </div>
            <ol aria-label="Delivery timeline">
              {stages.map(([key, label], index) => {
                const reached = index <= current;
                const at = tracking?.timeline.find((entry) => entry.status === key)?.at ?? (index === 0 ? order.placed_at : null);
                return (
                  <li key={key} aria-current={index === current ? "step" : undefined}
                    className="relative flex items-center gap-2.5 py-1.5 aria-[current=step]:font-semibold">
                    {index < stages.length - 1 && <span aria-hidden className={`absolute top-1/2 left-1 h-full w-px ${index < current ? "bg-primary" : "bg-border"}`} />}
                    <motion.span aria-hidden animate={index === current && !delivered ? { scale: [1, 1.5, 1] } : { scale: 1 }}
                      transition={{ duration: 1.4, repeat: index === current && !delivered ? Infinity : 0 }}
                      className={`relative size-[9px] rounded-full border ${reached ? "border-primary bg-primary" : "border-input bg-card"}`} />
                    <span className={`flex-1 ${reached ? "text-foreground" : "text-muted-foreground"}`}>{label}</span>
                    {at !== null && <time dateTime={new Date(at * 1000).toISOString()} className="text-xs tabular-nums text-muted-foreground">
                      {time.format(at * 1000)}
                    </time>}
                  </li>
                );
              })}
            </ol>
            {pollError && <p role="status" className="text-destructive">{pollError}</p>}

            <section aria-label="Order details" className="border-t border-border pt-3 tabular-nums">
              <ul className="space-y-1">
                {order.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3 text-muted-foreground">
                    <span>{item.qty} × {item.name}</span><span className="tabular-nums">{rupees(item.line_total)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex justify-between gap-2 border-t border-border pt-2 text-sm font-bold">
                <span>Total</span><span className="tabular-nums">{rupees(order.totals.total)}</span>
              </p>
              <div className="mt-2.5 flex items-start gap-2 border-t border-border pt-2.5 text-muted-foreground">
                <MapPin size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                <p><span className="font-semibold text-foreground">{order.address.label} · </span>
                  {order.address.line}, {order.address.city} {order.address.pincode}</p>
              </div>
            </section>
          </>
        )}
      </div>
      <footer className="shrink-0 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button className="h-10 w-full font-semibold" onClick={onClose}>Back to Genie</Button>
      </footer>
    </OrderDialog>
  );
}
