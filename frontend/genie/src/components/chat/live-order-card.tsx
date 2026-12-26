"use client";

import { Bike, CheckCircle2, ChefHat, ChevronRight, Clock, PackageCheck } from "lucide-react";
import { useEffect, useState } from "react";
import type { Tracking } from "@/lib/api";
import { streamSse } from "@/lib/sse";

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

const META: Record<string, { label: string; sub: string; icon: typeof Clock }> = {
  PLACED: { label: "Order placed", sub: "Waiting for restaurant", icon: Clock },
  ACCEPTED: { label: "Order accepted", sub: "Kitchen is getting started", icon: PackageCheck },
  PREPARING: { label: "Preparing your food", sub: "Freshly cooked in the kitchen", icon: ChefHat },
  OUT_FOR_DELIVERY: { label: "Out for delivery", sub: "On the way to your address", icon: Bike },
  DELIVERED: { label: "Delivered", sub: "Enjoy your meal", icon: CheckCircle2 },
  CANCELLED: { label: "Order cancelled", sub: "Tap to view details", icon: Clock },
};

/* Live order status card pushed over SSE inside the Genie chat thread (G3). */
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
  const status = tracking.status === "CONFIRMED" ? "ACCEPTED" : tracking.status;
  const info = META[status] ?? META.PLACED;
  const Icon = info.icon;
  const active = status !== "DELIVERED" && status !== "CANCELLED";
  const stepIndex = Math.max(0, STEPS.indexOf(status as (typeof STEPS)[number]));

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group block w-full rounded-2xl border border-primary/35 bg-card p-3.5 text-left transition-colors hover:border-primary"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`relative grid size-10 shrink-0 place-items-center rounded-xl ${
            active ? "bg-primary/15 text-primary" : "bg-rating/15 text-rating"
          }`}>
            <Icon size={19} aria-hidden />
            {active && (
              <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-card">
                <span className="block size-full animate-ping rounded-full bg-primary opacity-75" />
              </span>
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-extrabold tracking-tight text-foreground">{info.label}</p>
            <p className="truncate text-[12px] text-muted-foreground">{info.sub}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`rounded-full px-2.5 py-1 text-[12px] font-extrabold tabular-nums ${
            active ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
          }`}>
            {active ? `${tracking.eta_mins} min` : "View"}
          </span>
          <ChevronRight size={16} className="text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
        </div>
      </div>

      {status !== "CANCELLED" && (
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {STEPS.map((stage, i) => (
            <span
              key={stage}
              className={`h-1 flex-1 rounded-full transition-colors ${
                i <= stepIndex ? (active ? "bg-primary" : "bg-rating") : "bg-border"
              }`}
            />
          ))}
        </div>
      )}
    </button>
  );
}
