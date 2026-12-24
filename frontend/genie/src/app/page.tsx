"use client";

import { LogOut } from "lucide-react";
import { useCallback, useState, useSyncExternalStore } from "react";
import { CartPanel } from "@/components/cart-panel";
import { Login, Wordmark } from "@/components/login";
import { Button } from "@/components/ui/button";
import { Chat } from "@/components/chat";
import type { Session } from "@/lib/api";

const sessionKey = "twiggy-session";

function readSession() {
  try {
    return localStorage.getItem(sessionKey);
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function saveSession(session: Session | null) {
  if (session) localStorage.setItem(sessionKey, JSON.stringify(session));
  else localStorage.removeItem(sessionKey);
  window.dispatchEvent(new Event("storage"));
}

const logout = () => saveSession(null);

function Shell({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [cartRevision, setCartRevision] = useState(0);
  const firstName = session.user.name.trim().split(/\s+/)[0];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between px-4 sm:px-8">
          <Wordmark />
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
              {firstName[0]?.toUpperCase()}
            </span>
            <span className="max-w-32 truncate text-sm font-medium sm:max-w-48">{session.user.name}</span>
            <Button variant="ghost" size="icon" aria-label="Log out" title="Log out" onClick={logout}>
              <LogOut />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[90rem] flex-1 gap-5 px-4 pt-4 pb-24 sm:px-8 sm:pt-7 lg:grid-cols-[minmax(0,1fr)_23rem] lg:pb-7">
        <Chat firstName={firstName} token={session.token} onExpired={onExpired}
          onCartChange={() => setCartRevision((revision) => revision + 1)} />
        <CartPanel token={session.token} onExpired={onExpired} revision={cartRevision} />
      </main>
    </div>
  );
}

export default function Home() {
  const stored = useSyncExternalStore(subscribe, readSession, () => null);
  const expire = useCallback(() => { if (readSession() === stored) logout(); }, [stored]);
  let session: Session | null = null;
  if (stored) {
    try {
      const data = JSON.parse(stored);
      if (typeof data?.token === "string" && typeof data.user?.name === "string") session = data;
    } catch {
      // A malformed demo session can be replaced by signing in.
    }
  }
  return session ? <Shell key={session.token} session={session} onExpired={expire} /> : <Login onLogin={saveSession} />;
}
