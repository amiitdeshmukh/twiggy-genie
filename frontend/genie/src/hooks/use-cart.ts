"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dish, DishActions } from "@/components/food/food-card";
import { ApiError, humanError, type Cart } from "@/lib/api";
import { callTool } from "@/lib/mcp";

/* One key per tap; a resend carries the same one so it can't add twice.
   randomUUID is missing on plain-http LAN addresses, hence the fallback. */
const addArgs = (dishId: string) => ({
  dish_id: dishId, qty: 1,
  idempotency_key: crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-"),
});

export function useCart(token: string, onExpired: () => void) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [toast, setToast] = useState("");
  const [switchTo, setSwitchTo] = useState<Dish | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);

  const enqueue = (job: () => Promise<Cart>) => {
    pending.current += 1;
    const run = queue.current.then(job, job).finally(() => { pending.current -= 1; });
    queue.current = run.catch(() => {});
    return run;
  };

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }, []);

  const syncCart = useCallback((next: Cart) => {
    setCart(next);
    setLoading(false);
    if (pending.current === 0) {
      setQtyMap(Object.fromEntries(next.items.map((item) => [item.id, item.qty])));
    }
  }, []);

  const refreshCart = useCallback(() => {
    callTool<Cart>(token, "view_cart", {}, undefined, { retry: true })
      .then(syncCart)
      .catch((error: Error) => {
        setLoading(false);
        if (error instanceof ApiError && error.status === 401) onExpired();
      });
  }, [token, onExpired, syncCart]);

  useEffect(() => { refreshCart(); }, [refreshCart]);

  const count = Object.values(qtyMap).reduce((sum, qty) => sum + qty, 0);

  const onFailed = (fallback: string) => (error: Error) => {
    if (error instanceof ApiError && error.status === 401) onExpired();
    else { showToast(humanError(error, fallback)); refreshCart(); }
  };

  const actions: DishActions = {
    qtyOf: (dishId) => qtyMap[dishId] ?? 0,
    add: (dish: Dish) => {
      setQtyMap((map) => ({ ...map, [dish.id]: (map[dish.id] ?? 0) + 1 }));
      showToast(`Added ${dish.name}`);
      const args = addArgs(dish.id);
      enqueue(() => callTool<Cart>(token, "add_to_cart", args))
        .then(syncCart)
        .catch((error: Error) => {
          if (!/another restaurant/i.test(error.message)) return onFailed("Couldn't add that dish.")(error);
          setToast("");
          setSwitchTo(dish);
          refreshCart();
        });
    },
    setQty: (dish: Dish, qty: number) => {
      setQtyMap((map) => ({ ...map, [dish.id]: Math.max(0, qty) }));
      enqueue(() => qty <= 0
        ? callTool<Cart>(token, "remove_from_cart", { item_id: dish.id })
        : callTool<Cart>(token, "update_cart_item", { item_id: dish.id, qty }))
        .then(syncCart).catch(onFailed("Couldn't update your cart."));
    },
  };

  function replaceCart(dish: Dish) {
    setSwitchTo(null);
    enqueue(async () => {
      const { items } = await callTool<Cart>(token, "view_cart");
      for (const item of items) await callTool<Cart>(token, "remove_from_cart", { item_id: item.id });
      return callTool<Cart>(token, "add_to_cart", addArgs(dish.id));
    })
      .then((next) => { syncCart(next); showToast(`Added ${dish.name}`); })
      .catch(onFailed("Couldn't start a new cart."));
  }

  return {
    cart, loading, count, toast, switchTo, actions,
    syncCart, refreshCart, replaceCart, cancelSwitch: () => setSwitchTo(null),
  };
}
