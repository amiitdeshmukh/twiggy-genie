"use client";

import Link from "next/link";
import { LogOut, Plug } from "lucide-react";
import { useState } from "react";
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
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between px-4 sm:px-8">
          <Wordmark />
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link href="/connect" className="flex shrink-0 items-center gap-1.5 rounded-xl px-2 py-2 text-sm font-medium text-accent-foreground hover:bg-accent">
              <Plug size={16} aria-hidden />Connect
            </Link>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
              {firstName[0]?.toUpperCase()}
            </span>
            <span className="hidden truncate text-sm font-medium sm:block sm:max-w-48">{session.user.name}</span>
            <Button variant="ghost" size="icon" aria-label="Log out" title="Log out" onClick={logout}>
              <LogOut />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[90rem] flex-1 gap-5 px-4 pt-4 pb-24 sm:px-8 sm:pt-7 lg:grid-cols-[minmax(0,1fr)_23rem] lg:pb-7">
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
