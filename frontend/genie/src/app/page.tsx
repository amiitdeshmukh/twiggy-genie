"use client";

import Link from "next/link";
import { LogOut, Plug, Utensils } from "lucide-react";
import { useState } from "react";
import { CartPanel } from "@/components/cart-panel";
import { Checkout } from "@/components/checkout";
import { Login } from "@/components/login";
import { OrderTracking } from "@/components/order-tracking";
import { Button } from "@/components/ui/button";
import { Chat } from "@/components/chat";
import type { Cart, Session } from "@/lib/api";
import { logout, saveSession, useSession } from "@/lib/session";

function Shell({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [cartRevision, setCartRevision] = useState(0);
  const [checkout, setCheckout] = useState<Cart | null>(null);
  const [tracking, setTracking] = useState<{ id?: string; placed?: boolean } | null>(null);
  const firstName = session.user.name.trim().split(/\s+/)[0];
  const refreshCart = () => setCartRevision((revision) => revision + 1);

  function openTracking(id?: string, placed = false) {
    setCheckout(null);
    setTracking({ id, placed });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="h-13 border-b border-border bg-card">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
          <div className="flex shrink-0 items-center gap-2 text-[15px] font-semibold tracking-tight">
            <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Utensils size={16} aria-hidden />
            </span>
            Twiggy Genie
          </div>
          <div className="flex min-w-0 items-center gap-1 text-[13px] font-medium sm:gap-2">
            <Link href="/connect" className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-1.5 hover:bg-muted">
              <Plug size={14} aria-hidden />Connect
            </Link>
            <span title={session.user.name} className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
              {firstName[0]?.toUpperCase()}
            </span>
            <span className="hidden max-w-48 truncate min-[380px]:block">{firstName}</span>
            <Button variant="ghost" size="icon-sm" className="rounded-lg text-muted-foreground" aria-label="Log out" title="Log out" onClick={logout}>
              <LogOut />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:grid-cols-[minmax(0,1fr)_22rem] lg:pb-4">
        <Chat firstName={firstName} token={session.token} onExpired={onExpired}
          onCartChange={refreshCart} onTrack={(id, placed) => {
            if (!checkout) openTracking(id, placed);
          }} />
        <CartPanel token={session.token} onExpired={onExpired} revision={cartRevision} onCheckout={setCheckout} />
      </main>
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
