"use client";

import { ArrowRight, Leaf, LoaderCircle, Sparkles, Utensils } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type Session } from "@/lib/api";

export const accounts = [
  { name: "Demo", email: "demo@twiggy.in", password: "demo1234" },
  { name: "Priya", email: "priya@twiggy.in", password: "priya1234" },
];

export function Wordmark({ full = false }: { full?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
      <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
        <Sparkles size={19} aria-hidden />
      </span>
      {full ? "Twiggy Genie" : "Genie"}
    </div>
  );
}

export function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");

  async function login(email: string, password: string, source: string) {
    setPending(source);
    setError("");
    try {
      onLogin(await api<Session>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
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
    <main className="flex min-h-dvh items-center justify-center px-4 py-6 sm:px-8 sm:py-10">
      <div className="grid w-full min-w-0 max-w-5xl overflow-hidden rounded-3xl border border-border bg-card shadow-card md:grid-cols-[1.05fr_1fr]">
        <div className="plate-art relative hidden min-h-[36rem] place-items-center overflow-hidden text-white md:grid" aria-hidden>
          <div className="absolute size-[28rem] rounded-full border border-white/15" />
          <div className="absolute size-[23rem] rounded-full border border-dashed border-white/25" />
          <div className="absolute size-[17rem] rounded-full border border-white/35 bg-white/5 shadow-[0_18px_60px_#66210955]" />
          <div className="relative grid size-[13rem] -rotate-12 place-items-center rounded-full border border-white/35 text-[#ffe4bd]">
            <Utensils size={78} strokeWidth={1.1} />
            <Sparkles className="absolute -top-1 right-0 rotate-12" size={31} strokeWidth={1.25} />
            <Leaf className="absolute -bottom-5 -left-9 -rotate-12" size={34} strokeWidth={1.25} />
          </div>
        </div>

        <section className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col justify-center px-6 py-8 sm:px-12 sm:py-12">
          <Wordmark full />
          <h1 className="mt-9 max-w-sm text-[clamp(2.25rem,5vw,3.25rem)] leading-[1.03] font-semibold tracking-[-0.065em]">
            Order food by<br className="hidden min-[380px]:block" /> just asking.
          </h1>
          <p className="mt-3.5 max-w-xs text-sm leading-relaxed text-muted-foreground">
            Find a new favourite, build your cart and order in one conversation.
          </p>

          <form className="mt-7 grid gap-3.5" onSubmit={submit}>
            <label className="grid gap-1.5 text-sm font-medium">
              Email
              <Input name="email" type="email" autoComplete="username" placeholder="you@example.com" required />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Password
              <Input name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required />
            </label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="mt-1 w-full justify-between px-4" disabled={!!pending}>
              {pending === "form" ? "Signing in…" : "Sign in"}
              {pending === "form" ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
            </Button>
          </form>

          <div className="mt-6 border-t border-border pt-4">
            <p className="mb-2.5 text-xs font-medium text-muted-foreground">Try a demo account</p>
            <div className="grid grid-cols-2 gap-2">
              {accounts.map(({ name, email, password }) => (
                <Button key={name} variant="outline" className="justify-between" disabled={!!pending}
                  onClick={() => void login(email, password, name)}>
                  {name}
                  {pending === name ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
                </Button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
