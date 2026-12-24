"use client";

import Link from "next/link";
import { Clock3, House, LogOut, MapPin, Plug, ShoppingBag } from "lucide-react";
import { useCallback, useState } from "react";
import { CartPanel } from "@/components/cart-panel";
import { Checkout } from "@/components/checkout";
import { Login, Wordmark } from "@/components/login";
import { OrderTracking } from "@/components/order-tracking";
import { Button } from "@/components/ui/button";
import { Chat } from "@/components/chat";
import type { Cart, Session } from "@/lib/api";
import { logout, saveSession, useSession } from "@/lib/session";

function Shell({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [cartRevision, setCartRevision] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  const [checkout, setCheckout] = useState<Cart | null>(null);
  const [tracking, setTracking] = useState<{ id?: string; placed?: boolean } | null>(null);
  const firstName = session.user.name.trim().split(/\s+/)[0];
  const refreshCart = () => setCartRevision((revision) => revision + 1);
  const reportCount = useCallback((count: number) => setCartCount(count), []);

  function openTracking(id?: string, placed = false) {
    setCheckout(null);
    setTracking({ id, placed });
  }

  const navItem = "relative flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold text-muted-foreground";
  return (
    <div className="flex h-dvh flex-col">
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

      <nav aria-label="Main" className="flex shrink-0 border-t border-border bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <button type="button" className={`${navItem} text-primary`}
          onClick={() => window.dispatchEvent(new Event("twiggy:home"))}>
          <House size={19} aria-hidden />Home
        </button>
        <button type="button" className={navItem} onClick={() => openTracking()}>
          <Clock3 size={19} aria-hidden />Orders
        </button>
        <Link href="/connect" className={navItem}>
          <Plug size={19} aria-hidden />Connect
        </Link>
        <button type="button" className={navItem} aria-label={`Cart, ${cartCount} items`}
          onClick={() => window.dispatchEvent(new Event("twiggy:open-cart"))}>
          <span className="relative">
            <ShoppingBag size={19} aria-hidden />
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-2 grid min-w-4 place-items-center rounded-full bg-primary px-0.5 text-[10px] leading-4 font-bold text-white tabular-nums">
                {cartCount}
              </span>
            )}
          </span>
          Cart
        </button>
      </nav>

      {checkout && <Checkout cart={checkout} token={session.token} onExpired={onExpired}
        onClose={() => setCheckout(null)} onCheckOrders={() => { refreshCart(); openTracking(); }}
        onPlaced={(id) => { refreshCart(); openTracking(id, true); }} />}
      {tracking && <OrderTracking key={tracking.id ?? "latest"} {...tracking} token={session.token} onExpired={onExpired}
        onClose={() => setTracking(null)} />}
    </div>
  );
}

export default function Home() {
  const { session, expire } = useSession();
  return session ? <Shell key={session.token} session={session} onExpired={expire} /> : <Login onLogin={saveSession} />;
}
