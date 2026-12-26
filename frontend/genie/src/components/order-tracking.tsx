"use client";

import { LoaderCircle, MapPin } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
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

export function OrdersScreen({ id, placed, token, onExpired, onBrowse }: {
  id?: string; placed?: boolean; token: string; onExpired: () => void; onBrowse: () => void;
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
      if (document.hidden) {
        timer = setTimeout(() => void poll(orderId), 5000);
        return;
      }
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
  const deliveredAt = tracking?.timeline.find((entry) => entry.status === "DELIVERED")?.at;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-2 pb-6">
      <h1 className="text-[20px] font-bold tracking-tight">{placed ? "Order placed" : "Latest order"}</h1>
      <div className="mt-3 space-y-4 text-[14px] [overflow-wrap:anywhere]">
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
            <div role="status" className="rounded-2xl bg-accent px-4 py-3">
              <p className="text-[12.5px] font-semibold text-muted-foreground">{order.restaurant_name}</p>
              <p className="text-[32px] leading-tight font-bold tracking-tight text-accent-foreground tabular-nums">
                {!tracking ? "Checking…" : delivered ? "Delivered" : eta > 0 ? `${eta} min` : "Any moment"}
              </p>
              <p className="text-[13.5px] font-semibold">
                {delivered
                  ? deliveredAt && `Arrived at ${time.format(deliveredAt * 1000)}`
                  : stages[Math.max(0, current)][1]}
              </p>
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
      {order === null && !loadError && (
        <Button className="mt-5 h-11 rounded-full px-6 font-semibold" onClick={onBrowse}>
          Browse restaurants
        </Button>
      )}
    </div>
  );
}
