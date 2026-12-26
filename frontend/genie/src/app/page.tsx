"use client";

/* One screen, one job: Home / Menu / Genie / Cart / Checkout / Orders.
   Taps call MCP directly; only typed chat goes to the agent. */
import { Check } from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Restaurant } from "@/components/food/food-card";
import { ReplaceCart } from "@/components/food/replace-cart";
import { AppHeader, type Tab } from "@/components/layout/app-header";
import { CartBar } from "@/components/layout/cart-bar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { CartScreen } from "@/components/screens/cart-panel";
import { Checkout } from "@/components/screens/checkout";
import { Genie, type GenieHandle } from "@/components/screens/genie";
import { Home } from "@/components/screens/home";
import { Login } from "@/components/screens/login";
import { Menu } from "@/components/screens/menu";
import { OrdersScreen } from "@/components/screens/order-tracking";
import { useCart } from "@/hooks/use-cart";
import { useDeliveryAddress } from "@/hooks/use-delivery-address";
import { useKeyboardViewport } from "@/hooks/use-keyboard-viewport";
import type { Cart, Session } from "@/lib/api";
import { cityPrompts } from "@/lib/prompts";
import { warmBackend } from "@/lib/retry";
import { logout, saveSession, useSession } from "@/lib/session";

function Shell({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [tab, setTab] = useState<Tab>("home");
  const [menu, setMenu] = useState<Restaurant | null>(null);
  const [checkout, setCheckout] = useState<Cart | null>(null);
  const [tracking, setTracking] = useState<{ id?: string; placed?: boolean }>({});
  const [prompts, setPrompts] = useState(() => cityPrompts([]));
  const genie = useRef<GenieHandle>(null);

  useKeyboardViewport();
  const address = useDeliveryAddress(session, onExpired);
  const city = address === undefined ? undefined : address?.city ?? "";
  const {
    cart, loading: cartLoading, count: cartCount, toast, switchTo, actions,
    syncCart, refreshCart, replaceCart, cancelSwitch,
  } = useCart(session.token, onExpired);

  function go(next: Tab) {
    setTab(next);
    setMenu(null);
    setCheckout(null);
    if (next === "orders") setTracking({});
  }

  function openTracking(id?: string, placed = false) {
    setCheckout(null);
    setMenu(null);
    setTab("orders");
    setTracking({ id, placed });
  }

  const screen = checkout ? "checkout" : menu ? "menu" : tab;
  const activeTab = !menu && !checkout ? tab : null;
  const showCartBar = cartCount > 0 && (screen === "home" || screen === "menu");

  return (
    <MotionConfig reducedMotion="user">
      <div className="fixed inset-x-0 top-[var(--app-top,0px)] flex h-[var(--app-height,100dvh)] flex-col">
        <AppHeader address={address} userName={session.user.name} activeTab={activeTab}
          cartCount={cartCount} onNavigate={go} onLogout={logout} />

        {/* Each screen scrolls on its own. Home and Genie stay mounted so search,
            scroll position and the chat thread survive a visit elsewhere. */}
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className={screen === "home" ? "min-h-0 flex-1 overflow-y-auto overscroll-contain" : "hidden"}>
            <Home key={city ?? "pending"} city={city} token={session.token} onExpired={onExpired} onOpen={setMenu}
              onPrompts={setPrompts} onAsk={(text) => { go("genie"); genie.current?.ask(text); }} />
          </div>
          <div className={screen === "genie" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
            <Genie ref={genie} userId={session.user.id} city={city} prompts={prompts} token={session.token} actions={actions}
              onExpired={onExpired} onCartChange={refreshCart} onTrack={openTracking} onOpen={setMenu}
              onViewCart={() => go("cart")} />
          </div>
          {screen !== "home" && screen !== "genie" && (
            <motion.div key={screen + (menu?.id ?? "")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
              initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}>
              {checkout ? (
                <Checkout cart={checkout} token={session.token} onExpired={onExpired}
                  onClose={() => { setCheckout(null); setTab("cart"); }}
                  onCheckOrders={() => openTracking()}
                  onPlaced={(id) => { refreshCart(); openTracking(id, true); }} />
              ) : menu ? (
                <Menu token={session.token} restaurant={menu} actions={actions}
                  onBack={() => setMenu(null)} onExpired={onExpired} />
              ) : tab === "orders" ? (
                <OrdersScreen key={tracking.id ?? "latest"} {...tracking} token={session.token}
                  onExpired={onExpired} onBrowse={() => go("home")} />
              ) : (
                <CartScreen token={session.token} cart={cart} address={address} loading={cartLoading}
                  onExpired={onExpired} onCart={syncCart} onCheckout={setCheckout} onBrowse={() => go("home")} />
              )}
            </motion.div>
          )}
        </main>

        <CartBar show={showCartBar} count={cartCount} cart={cart} onViewCart={() => go("cart")} />
        <MobileNav activeTab={activeTab} cartCount={cartCount} onNavigate={go} />

        {switchTo && (
          <ReplaceCart from={cart?.restaurant_name} dish={switchTo.name}
            onKeep={cancelSwitch} onReplace={() => replaceCart(switchTo)} />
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
      else if (hiddenAt && Date.now() - hiddenAt > 10 * 60 * 1000) warmBackend(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  return session
    ? <Shell key={session.token} session={session} onExpired={expire} />
    : <Login onLogin={saveSession} />;
}
