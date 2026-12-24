"use client";

import Link from "next/link";
import { Clock3, House, LogOut, MapPin, Plug, ShoppingBag } from "lucide-react";
import { motion, MotionConfig } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { CartPanel } from "@/components/cart-panel";
import { Checkout } from "@/components/checkout";
import { Login, Wordmark } from "@/components/login";
import { OrderTracking } from "@/components/order-tracking";
import { Button } from "@/components/ui/button";
import { Chat } from "@/components/chat";
import type { Cart, Session } from "@/lib/api";
import { warmBackend } from "@/lib/retry";
import { logout, saveSession, useSession } from "@/lib/session";

function Shell({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [cartRevision, setCartRevision] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  const [checkout, setCheckout] = useState<Cart | null>(null);
  const [tracking, setTracking] = useState<{ id?: string; placed?: boolean } | null>(null);
  const [tab, setTab] = useState("home");
  // iOS keyboard: shell follows the visual viewport so the bottom composer
  // rides above the keyboard instead of hiding behind it.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => document.documentElement.style.setProperty("--app-height", `${viewport.height}px`);
    fit();
    viewport.addEventListener("resize", fit);
    return () => viewport.removeEventListener("resize", fit);
  }, []);
  const firstName = session.user.name.trim().split(/\s+/)[0];
  const refreshCart = () => setCartRevision((revision) => revision + 1);
  const reportCount = useCallback((count: number) => setCartCount(count), []);

  function openTracking(id?: string, placed = false) {
    setCheckout(null);
    setTracking({ id, placed });
  }

  const navItem = "relative flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold text-muted-foreground";
  return (
    <MotionConfig reducedMotion="user"><div className="flex h-[var(--app-height,100dvh)] flex-col">
      <header className="z-20 shrink-0 border-b border-border bg-white">
        <div className="mx-auto flex h-12 max-w-7xl items-center gap-3 px-3 sm:px-4">
          <Wordmark />
          <span className="flex min-w-0 items-center gap-1 text-[12.5px]">
            <MapPin size={14} className="shrink-0 text-primary" aria-hidden />
            <span className="truncate"><strong className="font-bold">Aundh, Pune</strong>
              <span className="hidden text-muted-foreground min-[480px]:inline"> · Deliver here</span></span>
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-1 text-[13px] font-medium">
            <Link href="/connect" className="hidden h-8 items-center gap-1 rounded-lg px-1.5 hover:bg-muted lg:flex">
              <Plug size={14} aria-hidden />Connect
            </Link>
            <span title={session.user.name} className="grid size-7 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
              {firstName[0]?.toUpperCase()}
            </span>
            <span className="hidden max-w-32 truncate min-[480px]:block">{firstName}</span>
            <Button variant="ghost" size="icon-sm" className="rounded-lg text-muted-foreground" aria-label="Log out" title="Log out" onClick={logout}>
              <LogOut />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-4 lg:p-4">
        <Chat token={session.token} onExpired={onExpired}
          onCartChange={refreshCart} onTrack={(id, placed) => {
            if (!checkout) openTracking(id, placed);
          }} />
        <CartPanel token={session.token} onExpired={onExpired} revision={cartRevision}
          onCheckout={setCheckout} onCountChange={reportCount} />
      </main>

      <nav aria-label="Main" className="relative flex shrink-0 border-t border-border bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {([
          ["home", House, "Home", () => { setTab("home"); window.dispatchEvent(new Event("twiggy:home")); }],
          ["orders", Clock3, "Orders", () => { setTab("orders"); openTracking(); }],
        ] as const).map(([key, Icon, label, action]) => (
          <button key={key} type="button" aria-current={tab === key ? "page" : undefined}
            className={`${navItem} ${tab === key ? "text-primary" : ""}`} onClick={action}>
            {tab === key && <motion.span layoutId="nav-pill" aria-hidden
              className="absolute inset-x-3 top-1 bottom-1 rounded-full bg-accent"
              transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
            <span className="relative flex flex-col items-center gap-0.5"><Icon size={19} aria-hidden />{label}</span>
          </button>
        ))}
        <Link href="/connect" className={navItem} onClick={() => setTab("connect")}>
          {tab === "connect" && <motion.span layoutId="nav-pill" aria-hidden
            className="absolute inset-x-3 top-1 bottom-1 rounded-full bg-accent"
            transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
          <span className="relative flex flex-col items-center gap-0.5"><Plug size={19} aria-hidden />Connect</span>
        </Link>
        <button type="button" aria-current={tab === "cart" ? "page" : undefined}
          className={`${navItem} ${tab === "cart" ? "text-primary" : ""}`}
          aria-label={`Cart, ${cartCount} items`}
          onClick={() => { setTab("cart"); window.dispatchEvent(new Event("twiggy:open-cart")); }}>
          {tab === "cart" && <motion.span layoutId="nav-pill" aria-hidden
            className="absolute inset-x-3 top-1 bottom-1 rounded-full bg-accent"
            transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
          <span className="relative flex flex-col items-center gap-0.5">
            <span className="relative">
              <ShoppingBag size={19} aria-hidden />
              {cartCount > 0 && (
                <motion.span key={cartCount} initial={{ scale: 0.4 }} animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 600, damping: 20 }}
                  className="absolute -top-1.5 -right-2 grid min-w-4 place-items-center rounded-full bg-primary px-0.5 text-[10px] leading-4 font-bold text-white tabular-nums">
                  {cartCount}
                </motion.span>
              )}
            </span>
            Cart
          </span>
        </button>
      </nav>

      {checkout && <Checkout cart={checkout} token={session.token} onExpired={onExpired}
        onClose={() => setCheckout(null)} onCheckOrders={() => { refreshCart(); openTracking(); }}
        onPlaced={(id) => { refreshCart(); openTracking(id, true); }} />}
      {tracking && <OrderTracking key={tracking.id ?? "latest"} {...tracking} token={session.token} onExpired={onExpired}
        onClose={() => setTracking(null)} />}
    </div></MotionConfig>
  );
}

export default function Home() {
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
  return session ? <Shell key={session.token} session={session} onExpired={expire} /> : <Login onLogin={saveSession} />;
}
