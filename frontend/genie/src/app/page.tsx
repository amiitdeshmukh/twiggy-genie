"use client";

import { ArrowUp, Clock3, Leaf, LogOut, ShoppingBag, Sparkles, Utensils } from "lucide-react";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { CartPanel } from "@/components/cart-panel";
import { Login, Wordmark } from "@/components/login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

const suggestions = [
  { text: "Find biryani restaurants", icon: Utensils },
  { text: "Veg options near Pune", icon: Leaf },
  { text: "Show my cart", icon: ShoppingBag },
  { text: "Track my last order", icon: Clock3 },
];

function Shell({ session, onExpired }: { session: Session; onExpired: () => void }) {
  const [draft, setDraft] = useState("");
  const composer = useRef<HTMLInputElement>(null);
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
        <section aria-label="Genie chat" className="flex min-h-[32rem] flex-col rounded-2xl border border-border bg-card shadow-card">
          <div className="grid flex-1 place-items-center px-4 py-10 sm:px-8 sm:py-16">
            <div className="w-full max-w-[29rem] text-center">
              <div className="mx-auto grid size-18 place-items-center rounded-[1.6rem] border border-[#eed4c0] bg-accent text-primary">
                <Sparkles size={31} strokeWidth={1.55} aria-hidden />
              </div>
              <h1 className="mt-5 text-[clamp(1.85rem,5vw,3.35rem)] leading-[1.04] font-semibold tracking-[-0.062em]">
                What sounds good,<br /> {firstName}?
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Start with a craving, a cuisine or a neighbourhood.
              </p>

              <div className="mx-auto mt-7 grid max-w-[27rem] gap-2 min-[460px]:grid-cols-2">
                {suggestions.map(({ text, icon: Icon }) => (
                  <Button key={text} variant="outline" className="justify-start bg-background px-3 text-left"
                    onClick={() => { setDraft(text); composer.current?.focus(); }}>
                    <Icon className="text-primary" />
                    {text}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[48rem] px-3 pb-3 sm:px-6 sm:pb-6">
            <div className="flex items-center gap-2 rounded-2xl border border-input bg-background p-2 focus-within:border-ring">
              <Input ref={composer} value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Message Genie"
                placeholder="Tell Genie what you’re craving…" className="border-transparent bg-transparent shadow-none focus-visible:border-transparent focus-visible:ring-0" />
              <Button size="icon" aria-label="Send message" disabled><ArrowUp /></Button>
            </div>
          </div>
        </section>

        <CartPanel token={session.token} onExpired={onExpired} />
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
