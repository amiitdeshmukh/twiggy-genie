"use client";

import Link from "next/link";
import { ChevronDown, LogOut, MapPin, Plug } from "lucide-react";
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
      <header className="sticky top-0 z-20 border-b border-border bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <Wordmark />
            <span className="hidden min-w-0 items-center gap-1 text-[12.5px] min-[560px]:flex">
              <MapPin size={14} className="shrink-0 text-primary" aria-hidden />
              <span className="truncate"><strong className="font-bold">Aundh, Pune</strong>
              <span className="text-muted-foreground"> · Deliver here</span></span>
              <ChevronDown size={13} className="shrink-0 text-muted-foreground" aria-hidden />
            </span>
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

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-4 lg:p-4">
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
