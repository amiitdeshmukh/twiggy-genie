"use client";

import { ArrowRight, LoaderCircle, Utensils } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type Session } from "@/lib/api";
import { loginPhoto } from "@/lib/food-images";
import { warmBackend } from "@/lib/retry";

export const accounts = [
  { name: "Demo", email: "demo@twiggy.in", password: "demo1234" },
  { name: "Priya", email: "priya@twiggy.in", password: "priya1234" },
];

export function Wordmark() {
  return (
    <div className="flex shrink-0 items-center gap-2 text-[15px] font-semibold tracking-tight">
      <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Utensils size={16} aria-hidden />
      </span>
      Twiggy Genie
    </div>
  );
}

export function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  // Start waking Render while the user reads the login screen.
  useEffect(() => { warmBackend(true); }, []);

  async function login(email: string, password: string, source: string) {
    setPending(source);
    setError("");
    try {
      onLogin(await api<Session>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        retry: true,
      }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t sign in. Try again.");
    } finally {
      setPending("");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void login(String(fields.get("email")).trim(), String(fields.get("password")), "form");
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-muted p-3 sm:p-4">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
        className="grid w-full max-w-sm overflow-hidden rounded-xl border border-border bg-card shadow-[0_8px_32px_rgba(28,25,23,0.10)] md:max-w-3xl md:grid-cols-[1fr_24rem]">
        <header className="relative flex min-h-40 flex-col justify-end overflow-hidden px-5 py-4 text-white md:min-h-0 md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={loginPhoto} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" aria-hidden />
          <div className="relative">
          <Wordmark />
          <p className="mt-2 max-w-72 text-[13px] leading-snug font-medium text-white/90">
            120 restaurants, 3,000 dishes. Order by chat, powered by MCP.
          </p>
          </div>
          <ul className="relative mt-6 hidden divide-y divide-white/15 border-y border-white/15 text-[13px] md:block [&>li]:py-3">
            <li>Flat offers, no coupon hunting</li>
            <li>Live cart and order tracking</li>
            <li className="flex flex-wrap gap-x-2 text-xs font-semibold">
              TWIGGY50 · FREEDEL · FIRSTORDER
            </li>
          </ul>
        </header>

        <section className="min-w-0 p-5 md:p-7">
          <h1 className="text-[22px] font-bold tracking-tight">Sign in to Twiggy Genie</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">Use your email and password or a demo account.</p>

          <form className="mt-5 grid gap-3 text-[13px]" onSubmit={submit}>
            <label className="grid gap-1.5 font-medium">
              Email
              <Input className="h-10 rounded-lg shadow-none" name="email" type="email" autoComplete="username" placeholder="you@example.com" required />
            </label>
            <label className="grid gap-1.5 font-medium">
              Password
              <Input className="h-10 rounded-lg shadow-none" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
            </label>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <Button type="submit" className="mt-1 h-10 w-full rounded-lg font-semibold disabled:opacity-80" disabled={!!pending}>
              {pending === "form" ? "Signing in…" : "Sign in"}
              {pending === "form" ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
            </Button>
          </form>

          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-2 text-[11px] font-semibold tracking-wide uppercase text-muted-foreground">Try a demo account</p>
            <div className="grid grid-cols-2 gap-2">
              {accounts.map(({ name, email, password }) => (
                <Button key={name} variant="outline" className="h-12 min-w-0 justify-start rounded-lg bg-card px-2.5 text-left shadow-none" disabled={!!pending}
                  onClick={() => void login(email, password, name)}>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold">{name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{email}</span>
                  </span>
                  {pending === name && <LoaderCircle className="animate-spin" />}
                </Button>
              ))}
            </div>
          </div>
        </section>
      </motion.div>
    </main>
  );
}
