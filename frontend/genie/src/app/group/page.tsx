"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Search, Users } from "lucide-react";
import { Rating, type Restaurant } from "@/components/food/food-card";
import { Login, Wordmark } from "@/components/screens/login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, humanError } from "@/lib/api";
import { callTool } from "@/lib/mcp";
import { saveSession, useSession } from "@/lib/session";

export default function GroupHubPage() {
  const router = useRouter();
  const { session } = useSession();
  const [joinCode, setJoinCode] = useState("");
  const [query, setQuery] = useState("");
  const [restaurants, setRestaurants] = useState<Restaurant[] | null>(null);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    callTool<{ restaurants: Restaurant[] }>(
      session.token,
      "search_restaurants",
      { sort: "rating", limit: 50 },
      controller.signal,
      { retry: true },
    )
      .then((res) => { if (!controller.signal.aborted) setRestaurants(res.restaurants.filter((r) => r.is_open !== false)); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(humanError(err, "Couldn't load restaurants.")); });
    return () => controller.abort();
  }, [session]);

  function joinGroup(event: FormEvent) {
    event.preventDefault();
    const cleaned = joinCode.trim().split("/").pop()?.toUpperCase() ?? "";
    if (!cleaned) return;
    router.push(`/group/${encodeURIComponent(cleaned)}`);
  }

  async function startGroup(restaurantId: string) {
    if (!session) return;
    setBusyId(restaurantId);
    setError("");
    try {
      const created = await api<{ code: string }>("/group-orders", {
        method: "POST",
        body: JSON.stringify({ restaurant_id: restaurantId }),
      }, session.token);
      router.push(`/group/${created.code}`);
    } catch (err) {
      setError(humanError(err, "Couldn't start group order."));
    } finally {
      setBusyId("");
    }
  }

  if (!session) return <Login onLogin={saveSession} />;

  const term = query.trim().toLowerCase();
  const shown = (restaurants ?? []).filter(
    (r) => !term || r.name.toLowerCase().includes(term) || r.city.toLowerCase().includes(term) || r.cuisines.some((c) => c.toLowerCase().includes(term)),
  );

  return (
    <main className="mx-auto min-h-dvh w-full max-w-2xl px-4 pt-2 pb-16">
      <header className="flex h-16 items-center justify-between">
        <Wordmark />
        <Link href="/" className="flex items-center gap-1.5 text-meta font-bold text-muted-foreground hover:text-foreground">
          <ArrowLeft size={16} aria-hidden />Back to app
        </Link>
      </header>

      <section className="mt-4">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[12px] font-bold text-primary">
          <Users size={13} aria-hidden />Group orders
        </p>
        <h1 className="mt-3 text-display font-extrabold tracking-tight">Order together with one link</h1>
        <p className="mt-1.5 text-body text-muted-foreground">
          Pick a restaurant to create a shareable link. Friends add their dishes without signing in, and you check out once.
        </p>

        <form onSubmit={joinGroup} className="mt-5 flex gap-2 rounded-2xl border border-border bg-card p-3">
          <Input value={joinCode} onChange={(e) => setJoinCode(e.target.value)}
            aria-label="Group order code or link" placeholder="Have a code? e.g. GRP4A2B1C"
            className="h-10 min-w-0 flex-1 rounded-xl bg-background" />
          <Button type="submit" variant="outline" className="h-10 shrink-0 rounded-xl px-4 font-bold">
            Join<ArrowRight size={15} aria-hidden />
          </Button>
        </form>
      </section>

      {error && <p role="alert" className="mt-4 rounded-xl bg-destructive/15 px-3.5 py-2.5 text-meta text-destructive">{error}</p>}

      <section className="mt-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-name font-bold">Start a new group order</h2>
          <label className="flex h-9 w-full items-center gap-2 rounded-full bg-card px-3 sm:w-64">
            <Search size={14} className="shrink-0 text-muted-foreground" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search restaurant or city" className="min-w-0 flex-1 bg-transparent text-meta outline-none" />
          </label>
        </div>

        {restaurants === null ? (
          <p className="mt-4 text-meta text-muted-foreground">Loading open restaurants…</p>
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card px-4">
            {shown.slice(0, 20).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="truncate font-bold">{r.name}</p>
                  <p className="flex items-center gap-1.5 text-meta text-muted-foreground">
                    <Rating value={r.rating} />
                    <span className="truncate">· {r.cuisines[0]} · {r.city} · {r.delivery_mins} min</span>
                  </p>
                </div>
                <Button type="button" size="sm" disabled={busyId === r.id} onClick={() => void startGroup(r.id)}
                  className="h-9 shrink-0 rounded-full px-4 font-bold">
                  {busyId === r.id ? "Creating…" : "Create link"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
