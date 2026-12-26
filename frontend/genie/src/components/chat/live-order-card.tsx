"use client";

import { useEffect, useState } from "react";
import type { Tracking } from "@/lib/api";
import { streamSse } from "@/lib/sse";

/* Live order status card pushed over SSE right inside the Genie chat thread (G3). */
export function LiveOrderCard({ orderId, token, onOpen }: {
  orderId: string;
  token: string;
  onOpen: () => void;
}) {
  const [tracking, setTracking] = useState<Tracking | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/twiggy/orders/${orderId}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;
        for await (const frame of streamSse(res.body)) {
          setTracking(JSON.parse(frame) as Tracking);
        }
      } catch {
        // Closed or aborted cleanly.
      }
    })();
    return () => controller.abort();
  }, [orderId, token]);

  if (!tracking) return null;
  const label = tracking.status.toLowerCase().replaceAll("_", " ");
  const active = tracking.status !== "DELIVERED" && tracking.status !== "CANCELLED";

  return (
    <button type="button" onClick={onOpen}
      className="mt-2 flex w-full items-center justify-between gap-3 rounded-xl border border-primary/40 bg-accent/50 px-3.5 py-2.5 text-left hover:border-primary">
      <div className="flex items-center gap-2.5">
        <span className={`size-2.5 rounded-full ${active ? "animate-pulse bg-primary" : "bg-rating"}`} aria-hidden />
        <div>
          <p className="text-[13px] font-bold capitalize">{label}</p>
          <p className="text-[11.5px] text-muted-foreground">Live order · {orderId}</p>
        </div>
      </div>
      <span className="text-[12.5px] font-bold text-primary">
        {active ? `~${tracking.eta_mins} min` : "View"}
      </span>
    </button>
  );
}
