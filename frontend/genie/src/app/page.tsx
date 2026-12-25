"use client";

/* One screen, one job: Home / Menu / Genie / Cart / Checkout / Orders.
   Taps call MCP directly; only typed chat goes to the agent. */
import Link from "next/link";
import { Check, ChevronUp, Clock3, House, LogOut, MapPin, ShoppingBag, Sparkles } from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CartScreen } from "@/components/cart-panel";
import { Checkout } from "@/components/checkout";
import type { Dish, DishActions, Restaurant } from "@/components/food-card";
import { Genie } from "@/components/genie";
import { Home } from "@/components/home";
import { Login, Wordmark } from "@/components/login";
import { Menu } from "@/components/menu";
import { OrdersScreen } from "@/components/order-tracking";
import { Button } from "@/components/ui/button";
import { ApiError, humanError, rupees, type Cart, type Session } from "@/lib/api";
import { callTool } from "@/lib/mcp";
import { warmBackend } from "@/lib/retry";
import { logout, saveSession, useSession } from "@/lib/session";

type Tab = "home" | "genie" | "orders" | "cart";

function Shell({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [tab, setTab] = useState<Tab>("home");
  const [menu, setMenu] = useState<Restaurant | null>(null);
  const [checkout, setCheckout] = useState<Cart | null>(null);
  const [tracking, setTracking] = useState<{ id?: string; placed?: boolean }>({});
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cartQueue = useRef<Promise<unknown>>(Promise.resolve());
  const pendingCart = useRef(0);
  const enqueueCart = (job: () => Promise<Cart>) => {
    pendingCart.current += 1;
    const run = cartQueue.current.then(job, job).finally(() => { pendingCart.current -= 1; });
    cartQueue.current = run.catch(() => {});
    return run;
  };
  const token = session.token;

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => document.documentElement.style.setProperty("--app-height", `${viewport.height}px`);
    fit();
    viewport.addEventListener("resize", fit);
    return () => viewport.removeEventListener("resize", fit);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }, []);

  const syncCart = useCallback((next: Cart) => {
    setCart(next);
    setCartLoading(false);
    // Don't let a slow server reply overwrite newer optimistic stepper taps.
    if (pendingCart.current === 0) {
      setQtyMap(Object.fromEntries(next.items.map((item) => [item.id, item.qty])));
    }
  }, []);

  const refreshCart = useCallback(() => {
    callTool<Cart>(token, "view_cart", {}, undefined, { retry: true })
      .then(syncCart)
      .catch((error: Error) => {
        setCartLoading(false);
        if (error instanceof ApiError && error.status === 401) onExpired();
      });
  }, [token, onExpired, syncCart]);
  useEffect(() => { refreshCart(); }, [refreshCart]);

  const cartCount = Object.values(qtyMap).reduce((sum, qty) => sum + qty, 0);

  const actions: DishActions = {
    qtyOf: (dishId) => qtyMap[dishId] ?? 0,
    add: (dish: Dish) => {
      // Instant stepper + toast; the MCP call confirms behind it.
      setQtyMap((map) => ({ ...map, [dish.id]: (map[dish.id] ?? 0) + 1 }));
      showToast(`Added ${dish.name}`);
      enqueueCart(() => callTool<Cart>(token, "add_to_cart", { dish_id: dish.id, qty: 1 }))
        .then(syncCart)
        .catch((error: Error) => {
          if (error instanceof ApiError && error.status === 401) onExpired();
          else { showToast(humanError(error, "Couldn't add that dish.")); refreshCart(); }
        });
    },
    setQty: (dish: Dish, qty: number) => {
      setQtyMap((map) => ({ ...map, [dish.id]: Math.max(0, qty) }));
      const call = enqueueCart(() => qty <= 0
        ? callTool<Cart>(token, "remove_from_cart", { item_id: dish.id })
        : callTool<Cart>(token, "update_cart_item", { item_id: dish.id, qty }));
      call.then(syncCart).catch((error: Error) => {
        if (error instanceof ApiError && error.status === 401) onExpired();
        else { showToast(humanError(error, "Couldn't update your cart.")); refreshCart(); }
      });
    },
  };

  function go(next: Tab) {
    setTab(next);
    setMenu(null);
    setCheckout(null);
    if (next === "orders") setTracking({});
  }
  function openTracking(id?: string, placed = false) {
    setCheckout(null);
    setMenu(null);
    setTracking({ id, placed });
    setTab("orders");
  }
  function applyCoupon(code: string) {
    enqueueCart(() => callTool<Cart>(token, "apply_coupon", { code }))
      .then((next) => { syncCart(next); showToast(`${code} applied`); })
      .catch((error: Error) => {
        if (error instanceof ApiError && error.status === 401) onExpired();
        else showToast(humanError(error, "That coupon didn't work."));
      });
  }

  const firstName = session.user.name.trim().split(/\s+/)[0];
  const screen = checkout ? "checkout" : menu ? "menu" : tab;
  const showCartBar = cartCount > 0 && (screen === "home" || screen === "menu");

  const nav = [
    ["home", House, "Home"],
    ["genie", Sparkles, "Genie"],
    ["orders", Clock3, "Orders"],
    ["cart", ShoppingBag, "Cart"],
  ] as const;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-[var(--app-height,100dvh)] flex-col">
        <header className="z-20 shrink-0 bg-white">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
            <Wordmark />
            <span className="flex shrink-0 items-center gap-1 text-[12.5px]">
              <MapPin size={14} className="shrink-0 text-primary" aria-hidden />
              <strong className="truncate font-bold">Aundh, Pune</strong>
            </span>
            <nav aria-label="Main" className="ml-6 hidden items-center gap-1 lg:flex">
              {nav.map(([key, , label]) => (
                <button key={key} type="button" aria-current={tab === key && !menu && !checkout ? "page" : undefined}
                  onClick={() => go(key)}
                  className={`relative rounded-full px-4 py-2 text-[13.5px] font-semibold ${tab === key && !menu && !checkout ? "text-primary" : "text-muted-foreground"}`}>
                  {tab === key && !menu && !checkout && (
                    <motion.span layoutId="top-nav-pill" aria-hidden className="absolute inset-0 rounded-full bg-accent"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                  )}
                  <span className="relative">
                    {label}{key === "cart" && cartCount > 0 ? ` (${cartCount})` : ""}
                  </span>
                </button>
              ))}
            </nav>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <Link href="/connect" className="rounded-full px-2.5 py-1.5 text-[12.5px] font-medium text-muted-foreground hover:bg-muted">
                Connect
              </Link>
              <span title={session.user.name}
                className="hidden size-8 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground min-[480px]:grid">
                {firstName[0]?.toUpperCase()}
              </span>
              <Button variant="ghost" size="icon-sm" className="rounded-full text-muted-foreground"
                aria-label="Log out" title="Log out" onClick={logout}>
                <LogOut />
              </Button>
            </div>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={screen + (menu?.id ?? "")} className="flex min-h-0 flex-1 flex-col"
              initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}>
              {checkout ? (
                <Checkout cart={checkout} token={token} onExpired={onExpired}
                  onClose={() => { setCheckout(null); setTab("cart"); }}
                  onCheckOrders={() => openTracking()}
                  onPlaced={(id) => { refreshCart(); openTracking(id, true); }} />
              ) : menu ? (
                <Menu token={token} restaurant={menu} actions={actions}
                  onBack={() => setMenu(null)} onExpired={onExpired} />
              ) : tab === "home" ? (
                <Home token={token} onExpired={onExpired}
                  onOpen={setMenu} onGenie={() => go("genie")} />
              ) : tab === "genie" ? null : tab === "orders" ? (
                <OrdersScreen key={tracking.id ?? "latest"} {...tracking} token={token}
                  onExpired={onExpired} onBrowse={() => go("home")} />
              ) : (
                <CartScreen token={token} cart={cart} loading={cartLoading} onExpired={onExpired}
                  onCart={syncCart} onCheckout={setCheckout} onBrowse={() => go("home")} />
              )}
            </motion.div>
          </AnimatePresence>
          <div className={screen === "genie" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
            <Genie token={token} actions={actions} onExpired={onExpired}
              onCartChange={refreshCart} onTrack={openTracking} onOpen={setMenu}
              onViewCart={() => go("cart")} onApplyCoupon={applyCoupon} />
          </div>
        </main>

        <AnimatePresence initial={false}>
          {showCartBar && (
            <motion.div key="cart-bar" className="shrink-0 overflow-hidden bg-white px-4"
              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}>
              <div className="mx-auto max-w-3xl py-2 lg:max-w-5xl">
                <Button onClick={() => go("cart")}
                  className="h-12 w-full justify-between rounded-full bg-[#1c1917] px-5 text-[14.5px] font-bold text-white shadow-[0_4px_16px_rgba(28,25,23,0.25)] hover:bg-black">
                  <motion.span key={cartCount} className="tabular-nums" initial={{ scale: 1.12 }}
                    animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
                    {cartCount} {cartCount === 1 ? "item" : "items"}
                    {cart && cart.items.reduce((n, i) => n + i.qty, 0) === cartCount ? ` · ${rupees(cart.totals.total)}` : ""}
                  </motion.span>
                  <span className="flex items-center gap-1">View cart <ChevronUp aria-hidden /></span>
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <nav aria-label="Main" className="relative flex shrink-0 border-t border-border bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {nav.map(([key, Icon, label]) => {
            const active = tab === key && !menu && !checkout;
            return (
              <button key={key} type="button" aria-current={active ? "page" : undefined}
                aria-label={key === "cart" ? `Cart, ${cartCount} items` : label}
                onClick={() => go(key)}
                className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${active ? "text-primary" : "text-muted-foreground"}`}>
                {active && (
                  <motion.span layoutId="nav-pill" aria-hidden
                    className="absolute inset-x-3 top-1 bottom-1 rounded-full bg-accent"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                )}
                <span className="relative flex flex-col items-center gap-0.5">
                  <span className="relative">
                    <Icon size={20} aria-hidden />
                    {key === "cart" && cartCount > 0 && (
                      <motion.span key={cartCount} initial={{ scale: 0.4 }} animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 600, damping: 20 }}
                        className="absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full bg-primary px-0.5 text-[10px] leading-4 font-bold text-white tabular-nums">
                        {cartCount}
                      </motion.span>
                    )}
                  </span>
                  {label}
                </span>
              </button>
            );
          })}
        </nav>

        <AnimatePresence>
          {toast && (
            <motion.p key={toast} role="status"
              className="fixed top-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#1c1917] px-4 py-2 text-[13px] font-semibold whitespace-nowrap text-white shadow-[0_6px_20px_rgba(28,25,23,0.3)]"
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: "easeOut" }}>
              <Check size={14} className="text-[#4ade80]" aria-hidden />{toast}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export default function Page() {
  const { session, expire } = useSession();
  useEffect(() => {
    warmBackend(true);
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 10 * 60_000) warmBackend(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  return session
    ? <Shell key={session.token} session={session} onExpired={expire} />
    : <Login onLogin={saveSession} />;
}
