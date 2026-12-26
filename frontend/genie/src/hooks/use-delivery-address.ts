"use client";

import { useEffect, useState } from "react";
import { ApiError, type Address, type Session } from "@/lib/api";
import { callTool } from "@/lib/mcp";

/* The first saved address decides which city Home shows. Cached per user so a
   reload can paint the feed before the backend answers. */
export function useDeliveryAddress(session: Session, onExpired: () => void) {
  const key = `twiggy-address:${session.user.id}`;
  const [address, setAddress] = useState<Address | null | undefined>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined; } catch { return undefined; }
  });

  useEffect(() => {
    const controller = new AbortController();
    callTool<{ addresses: Address[] }>(session.token, "list_addresses", {}, controller.signal, { retry: true })
      .then(({ addresses }) => {
        setAddress(addresses[0] ?? null);
        if (addresses[0]) localStorage.setItem(key, JSON.stringify(addresses[0]));
      })
      .catch((error: Error) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) onExpired();
        else setAddress((saved) => saved ?? null);
      });
    return () => controller.abort();
  }, [session.token, key, onExpired]);

  return address;
}
