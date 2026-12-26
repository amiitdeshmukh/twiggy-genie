"use client";

/* One screen, one job: Home / Menu / Genie / Cart / Checkout / Orders.
   Taps call MCP directly; only typed chat goes to the agent. */
import Link from "next/link";
import { Check, ChevronUp, House, LogOut, MapPin, ReceiptText, ShoppingBag } from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CartScreen } from "@/components/cart-panel";
import { Checkout } from "@/components/checkout";
import type { Dish, DishActions, Restaurant } from "@/components/food-card";
import { Genie, type GenieHandle } from "@/components/genie";
import { GenieGlyph } from "@/components/genie-glyph";
import { Home } from "@/components/home";
import { Login, Wordmark } from "@/components/login";
import { Menu } from "@/components/menu";
import { OrdersScreen } from "@/components/order-tracking";
import { ReplaceCart } from "@/components/replace-cart";
import { Button } from "@/components/ui/button";
import { ApiError, humanError, rupees, type Address, type Cart, type Session } from "@/lib/api";
import { callTool } from "@/lib/mcp";
import { cityPrompts } from "@/lib/prompts";
import { warmBackend } from "@/lib/retry";
import { logout, saveSession, useSession } from "@/lib/session";

type Tab = "home" | "genie" | "orders" | "cart";

/* One key per tap; a resend carries the same one so it can't add twice.
   randomUUID is missing on plain-http LAN addresses, hence the fallback. */
const addArgs = (dishId: string) => ({
  dish_id: dishId, qty: 1,
  idempotency_key: crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-"),
});

/* The first saved address decides which city Home shows. It is remembered so a
   reload can paint the cached feed before the backend answers. */
function useDeliveryAddress(session: Session, onExpired: () => void) {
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

function Shell({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [tab, setTab] = useState<Tab>("home");
  const [menu, setMenu] = useState<Restaurant | null>(null);
  const [checkout, setCheckout] = useState<Cart | null>(null);
  const [tracking, setTracking] = useState<{ id?: string; placed?: boolean }>({});
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [toast, setToast] = useState("");
  const [switchTo, setSwitchTo] = useState<Dish | null>(null);
  const [prompts, setPrompts] = useState(() => cityPrompts([]));
  const genie = useRef<GenieHandle>(null);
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
  const address = useDeliveryAddress(session, onExpired);
  // undefined while loading; "" when there is no address, which shows every city.
  const city = address === undefined ? undefined : address?.city ?? "";

  // The iOS keyboard covers the page instead of resizing it, so the app follows the visible area.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const fit = () => {
      if (viewport.scale > 1.01) return; // leave pinch-zoom alone
      const opened = root.clientHeight - viewport.height > 150;
      const justOpened = opened && !root.hasAttribute("data-keyboard");
      root.style.setProperty("--app-height", `${viewport.height}px`);
      root.style.setProperty("--app-top", `${viewport.offsetTop}px`);
      root.toggleAttribute("data-keyboard", opened);
      if (justOpened) document.activeElement?.scrollIntoView({ block: "nearest" });
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      root.removeAttribute("data-keyboard");
    };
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

  const cartFailed = (fallback: string) => (error: Error) => {
    if (error instanceof ApiError && error.status === 401) onExpired();
    else { showToast(humanError(error, fallback)); refreshCart(); }
  };

  const actions: DishActions = {
    qtyOf: (dishId) => qtyMap[dishId] ?? 0,
    add: (dish: Dish) => {
      // Instant stepper + toast; the MCP call confirms behind it.
      setQtyMap((map) => ({ ...map, [dish.id]: (map[dish.id] ?? 0) + 1 }));
      showToast(`Added ${dish.name}`);
      const args = addArgs(dish.id);
      enqueueCart(() => callTool<Cart>(token, "add_to_cart", args))
        .then(syncCart)
        .catch((error: Error) => {
          if (!/another restaurant/i.test(error.message)) return cartFailed("Couldn't add that dish.")(error);
          setToast("");
          setSwitchTo(dish);
          refreshCart();
        });
    },
    setQty: (dish: Dish, qty: number) => {
      setQtyMap((map) => ({ ...map, [dish.id]: Math.max(0, qty) }));
      enqueueCart(() => qty <= 0
        ? callTool<Cart>(token, "remove_from_cart", { item_id: dish.id })
        : callTool<Cart>(token, "update_cart_item", { item_id: dish.id, qty }))
        .then(syncCart).catch(cartFailed("Couldn't update your cart."));
    },
  };

  function replaceCart(dish: Dish) {
    setSwitchTo(null);
    enqueueCart(async () => {
      const { items } = await callTool<Cart>(token, "view_cart");
      for (const item of items) await callTool<Cart>(token, "remove_from_cart", { item_id: item.id });
      return callTool<Cart>(token, "add_to_cart", addArgs(dish.id));
    })
      .then((next) => { syncCart(next); showToast(`Added ${dish.name}`); })
      .catch(cartFailed("Couldn't start a new cart."));
  }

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

  const screen = checkout ? "checkout" : menu ? "menu" : tab;
  const showCartBar = cartCount > 0 && (screen === "home" || screen === "menu");

  const nav = [
    ["home", House, "Home"],
    ["genie", GenieGlyph, "Genie"],
    ["orders", ReceiptText, "Orders"],
    ["cart", ShoppingBag, "Cart"],
  ] as const;

  return (
    <MotionConfig reducedMotion="user">
      <div className="fixed inset-x-0 top-[var(--app-top,0px)] flex h-[var(--app-height,100dvh)] flex-col">
        <header className="z-20 shrink-0 bg-background">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 lg:h-20">
            <Wordmark compact />
            <p className="flex min-w-0 items-center gap-1.5 leading-tight">
              <MapPin size={18} className="shrink-0 text-primary" aria-hidden />
              <span className="min-w-0">
                <span className="block text-meta font-bold">{address ? address.label : "Delivery"}</span>
                <span className="block truncate text-[11.5px] text-muted-foreground lg:text-[13px]">
                  {address ? `${address.line}, ${address.city}` : address === null ? "No saved address" : "Loading…"}
                </span>
              </span>
            </p>
            <nav aria-label="Main" className="ml-6 hidden items-center gap-1 lg:flex">
              {nav.map(([key, , label]) => {
                const active = tab === key && !menu && !checkout;
                return (
                  <button key={key} type="button" aria-current={active ? "page" : undefined}
                    onClick={() => go(key)}
                    className={key === "genie"
                      ? "mx-1 flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-body font-bold text-primary-foreground"
                      : `relative rounded-full px-4 py-2 text-body font-semibold ${active ? "text-primary" : "text-muted-foreground"}`}>
                    {key === "genie" && <GenieGlyph size={18} />}
                    {active && key !== "genie" && (
                      <motion.span layoutId="top-nav-pill" aria-hidden className="absolute inset-0 rounded-full bg-accent"
                        transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                    )}
                    <span className="relative">
                      {key === "genie" ? "Ask Genie" : label}{key === "cart" && cartCount > 0 ? ` (${cartCount})` : ""}
                    </span>
                  </button>
                );
              })}
            </nav>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <Link href="/connect" className="rounded-full px-2.5 py-1.5 text-meta font-medium text-muted-foreground hover:bg-muted">
                Connect
              </Link>
              <Button variant="ghost" size="icon-sm" className="rounded-full text-muted-foreground"
                aria-label="Log out" title={`Log out ${session.user.name}`} onClick={logout}>
                <LogOut />
              </Button>
            </div>
          </div>
        </header>

        {/* Each screen scrolls on its own. Home and Genie stay mounted so search,
            scroll position and the chat thread survive a visit elsewhere. */}
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className={screen === "home" ? "min-h-0 flex-1 overflow-y-auto overscroll-contain" : "hidden"}>
            <Home key={city ?? "pending"} city={city} token={token} onExpired={onExpired} onOpen={setMenu}
              onPrompts={setPrompts} onAsk={(text) => { go("genie"); genie.current?.ask(text); }} />
          </div>
          <div className={screen === "genie" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
            <Genie ref={genie} city={city} prompts={prompts} token={token} actions={actions} onExpired={onExpired}
              onCartChange={refreshCart} onTrack={openTracking} onOpen={setMenu}
              onViewCart={() => go("cart")} />
          </div>
          {screen !== "home" && screen !== "genie" && (
            <motion.div key={screen + (menu?.id ?? "")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
              initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}>
              {checkout ? (
                <Checkout cart={checkout} token={token} onExpired={onExpired}
                  onClose={() => { setCheckout(null); setTab("cart"); }}
                  onCheckOrders={() => openTracking()}
                  onPlaced={(id) => { refreshCart(); openTracking(id, true); }} />
              ) : menu ? (
                <Menu token={token} restaurant={menu} actions={actions}
                  onBack={() => setMenu(null)} onExpired={onExpired} />
              ) : tab === "orders" ? (
                <OrdersScreen key={tracking.id ?? "latest"} {...tracking} token={token}
                  onExpired={onExpired} onBrowse={() => go("home")} />
              ) : (
                <CartScreen token={token} cart={cart} address={address} loading={cartLoading} onExpired={onExpired}
                  onCart={syncCart} onCheckout={setCheckout} onBrowse={() => go("home")} />
              )}
            </motion.div>
          )}
        </main>

        <AnimatePresence initial={false}>
          {showCartBar && (
            <motion.div key="cart-bar" className="shrink-0 overflow-hidden bg-background px-4 in-data-keyboard:hidden"
              initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}>
              <div className="mx-auto max-w-6xl py-2">
                <Button onClick={() => go("cart")}
                  className="h-12 w-full justify-between rounded-md px-5 text-[14.5px] font-bold">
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

        <nav aria-label="Main" className="relative flex shrink-0 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] in-data-keyboard:hidden lg:hidden">
          {nav.map(([key, Icon, label]) => {
            const active = tab === key && !menu && !checkout;
            if (key === "genie") {
              return (
                <button key={key} type="button" aria-current={active ? "page" : undefined} onClick={() => go(key)}
                  className="m-1.5 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl bg-primary text-[11.5px] font-extrabold text-primary-foreground">
                  <Icon size={25} aria-hidden />
                  Ask Genie
                </button>
              );
            }
            return (
              <button key={key} type="button" aria-current={active ? "page" : undefined}
                aria-label={key === "cart" ? `Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}` : label}
                onClick={() => go(key)}
                className={`relative flex flex-1 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-semibold ${active ? "text-primary" : "text-muted-foreground"}`}>
                {active && (
                  <motion.span layoutId="nav-mark" aria-hidden
                    className="absolute top-0 h-[3px] w-8 rounded-b-full bg-primary"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                )}
                <span className="flex flex-col items-center gap-1">
                  <span className="relative">
                    {/* Two-tone when active: same outline, soft fill. */}
                    <Icon size={23} aria-hidden strokeWidth={active ? 2.1 : 1.7}
                      fill={active ? "currentColor" : "none"} fillOpacity={0.25} />
                    {key === "cart" && cartCount > 0 && (
                      <motion.span key={cartCount} initial={{ scale: 0.4 }} animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 600, damping: 20 }}
                        className="absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full bg-primary px-0.5 text-[10px] leading-4 font-bold text-primary-foreground tabular-nums">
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

        {switchTo && (
          <ReplaceCart from={cart?.restaurant_name} dish={switchTo.name}
            onKeep={() => setSwitchTo(null)} onReplace={() => replaceCart(switchTo)} />
        )}

        <AnimatePresence>
          {toast && (
            <motion.p key={toast} role="status"
              className="fixed top-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-md bg-foreground px-4 py-2 text-[13px] font-semibold whitespace-nowrap text-background"
              initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: "easeOut" }}>
              <Check size={14} aria-hidden />{toast}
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
