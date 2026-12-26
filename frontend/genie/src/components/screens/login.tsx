"use client";

import { ArrowRight, LoaderCircle } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { GenieGlyph } from "@/components/food/genie-glyph";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type Session } from "@/lib/api";
import { loginPhoto } from "@/lib/food-images";
import { warmBackend } from "@/lib/retry";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
const DIETS = [
  ["nonveg", "Non-veg"],
  ["veg", "Vegetarian"],
  ["jain", "Jain"],
  ["eggetarian", "Eggetarian"],
] as const;
const ALLERGENS = ["peanut", "dairy", "egg", "gluten", "shellfish", "soy", "tree_nut"] as const;

export function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <div className="flex shrink-0 items-center gap-2 text-[15px] font-semibold tracking-tight">
      <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
        <GenieGlyph size={19} />
      </span>
      <span className={compact ? "sr-only sm:not-sr-only" : undefined}>Twiggy Genie</span>
    </div>
  );
}

export function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function toggleAllergen(item: string) {
    setAllergens((prev) => prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]);
  }

  // Start waking Render while the user reads the screen.
  useEffect(() => { warmBackend(true); }, []);

  function switchMode(next: "signin" | "signup") {
    setMode(next);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const endpoint = mode === "signup" ? "/auth/signup" : "/auth/login";
      const rawBudget = String(fields.get("budget") || "").trim();
      const payload = mode === "signup"
        ? {
            name: String(fields.get("name")).trim(),
            email: String(fields.get("email")).trim(),
            password: String(fields.get("password")),
            city: String(fields.get("city")),
            address_line: String(fields.get("address_line")).trim(),
            pincode: String(fields.get("pincode")).trim(),
            diet: String(fields.get("diet") || "nonveg"),
            allergens,
            budget: rawBudget ? Number(rawBudget) : null,
          }
        : {
            email: String(fields.get("email")).trim(),
            password: String(fields.get("password")),
          };
      onLogin(await api<Session>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
        retry: mode === "signin",
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-muted p-3 sm:p-4">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
        className="grid w-full max-w-sm overflow-hidden rounded-xl border border-border bg-card shadow-[0_8px_32px_rgba(28,25,23,0.10)] md:max-w-3xl md:grid-cols-[1fr_25rem]">
        <header className="relative flex min-h-40 flex-col justify-end overflow-hidden px-5 py-4 text-white md:min-h-0 md:p-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={loginPhoto} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" aria-hidden />
          <div className="relative">
            <Wordmark />
            <p className="mt-2 max-w-72 text-[13px] leading-snug font-medium text-white/90">
              120 restaurants, 3,000 dishes. Browse, or ask Genie.
            </p>
          </div>
        </header>

        <section className="min-w-0 p-5 md:p-7">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {(["signin", "signup"] as const).map((tab) => (
              <button key={tab} type="button" onClick={() => switchMode(tab)}
                className={`rounded-lg py-2 text-[13px] font-bold transition-colors ${
                  mode === tab ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                }`}>
                {tab === "signin" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <h1 className="mt-5 text-[22px] font-bold tracking-tight">
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h1>

          <form className="mt-4 grid gap-3 text-[13px]" onSubmit={submit}>
            {mode === "signup" && (
              <label className="grid gap-1.5 font-medium">
                Full name
                <Input className="h-10 rounded-lg shadow-none" name="name" autoComplete="name"
                  placeholder="Amit Deshmukh" required />
              </label>
            )}
            <label className="grid gap-1.5 font-medium">
              Email
              <Input className="h-10 rounded-lg shadow-none" name="email" type="email" autoComplete="username"
                placeholder="you@example.com" required />
            </label>
            <label className="grid gap-1.5 font-medium">
              Password
              <Input className="h-10 rounded-lg shadow-none" name="password" type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                minLength={mode === "signup" ? 6 : undefined}
                placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"} required />
            </label>

            {mode === "signup" && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="grid gap-1.5 font-medium">
                    City
                    <select name="city" defaultValue="Bengaluru"
                      className="h-10 rounded-lg border border-input bg-card px-2.5 text-foreground outline-none focus:border-ring">
                      {CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1.5 font-medium">
                    Pincode
                    <Input className="h-10 rounded-lg shadow-none" name="pincode" inputMode="numeric"
                      pattern="\d{6}" maxLength={6} placeholder="411007" required />
                  </label>
                </div>
                <label className="grid gap-1.5 font-medium">
                  Delivery address
                  <Input className="h-10 rounded-lg shadow-none" name="address_line" autoComplete="street-address"
                    placeholder="Flat 1, Block D, Aundh" required />
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="grid gap-1.5 font-medium">
                    Diet
                    <select name="diet" defaultValue="nonveg"
                      className="h-10 rounded-lg border border-input bg-card px-2.5 text-foreground outline-none focus:border-ring">
                      {DIETS.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1.5 font-medium">
                    Budget (₹, optional)
                    <Input className="h-10 rounded-lg shadow-none" name="budget" type="number" min={50} max={50000}
                      placeholder="500" />
                  </label>
                </div>
                <fieldset className="grid gap-1.5">
                  <legend className="font-medium">Allergens to block (optional)</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGENS.map((item) => {
                      const active = allergens.includes(item);
                      return (
                        <button key={item} type="button" aria-pressed={active} onClick={() => toggleAllergen(item)}
                          className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}>
                          {item.replace("_", " ")}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </>
            )}

            {error && <p role="alert" className="text-destructive">{error}</p>}
            <Button type="submit" className="mt-1 h-10 w-full rounded-lg font-semibold disabled:opacity-80" disabled={pending}>
              {pending
                ? (mode === "signup" ? "Creating account…" : "Signing in…")
                : (mode === "signup" ? "Create account" : "Sign in")}
              {pending ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
            </Button>
          </form>
        </section>
      </motion.div>
    </main>
  );
}
