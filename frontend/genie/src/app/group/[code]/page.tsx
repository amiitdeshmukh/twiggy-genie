"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, Copy, Plus, ShoppingBag, Users } from "lucide-react";
import { DietMark } from "@/components/food/diet-mark";
import { Wordmark } from "@/components/screens/login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, rupees } from "@/lib/api";
import { useSession } from "@/lib/session";

type GroupItem = { guest: string; dish_id: string; name: string; price: number; qty: number; veg_type: string };
type MenuDish = { id: string; name: string; price: number; veg_type: string };
type GroupData = {
  code: string;
  host_user_id: string;
  host_name: string;
  restaurant_id: string;
  restaurant_name: string;
  items: GroupItem[];
  total: number;
  merged: boolean;
  menu: MenuDish[];
};

export default function GroupOrderPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { session } = useSession();
  const [group, setGroup] = useState<GroupData | null>(null);
  const [guest, setGuest] = useState(() => session?.user.name ?? "");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [merging, setMerging] = useState(false);

  const load = useCallback(() => {
    if (!code) return;
    api<GroupData>(`/group-orders/${encodeURIComponent(code)}`)
      .then((data) => { setGroup(data); setError(""); })
      .catch((err: Error) => setError(err.message));
  }, [code]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [load]);

  async function addDish(dishId: string) {
    const name = guest.trim();
    if (!name) { setError("Enter your name first so everyone knows whose dish it is."); return; }
    setError("");
    try {
      const updated = await api<GroupData>(`/group-orders/${encodeURIComponent(code)}/items`, {
        method: "POST",
        body: JSON.stringify({ guest: name, dish_id: dishId, qty: 1 }),
      });
      setGroup(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add dish.");
    }
  }

  async function merge() {
    if (!session) return;
    setMerging(true);
    setError("");
    try {
      await api(`/group-orders/${encodeURIComponent(code)}/merge`, { method: "POST" }, session.token);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't merge group order.");
    } finally {
      setMerging(false);
    }
  }

  function copyLink() {
    void navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const isHost = Boolean(session && group && session.user.id === group.host_user_id);

  return (
    <main className="mx-auto min-h-dvh w-full max-w-2xl px-4 pt-2 pb-16">
      <header className="flex h-16 items-center justify-between">
        <Wordmark />
        <Link href="/" className="flex items-center gap-1.5 text-meta font-bold text-muted-foreground hover:text-foreground">
          <ArrowLeft size={16} aria-hidden />Back to app
        </Link>
      </header>

      {error && <p role="alert" className="mt-3 rounded-xl bg-destructive/15 px-3.5 py-2.5 text-meta text-destructive">{error}</p>}

      {!group ? (
        <p className="mt-8 text-muted-foreground">{error ? "Group order not found." : "Loading group order…"}</p>
      ) : (
        <>
          <section className="mt-4 rounded-2xl border border-primary/40 bg-accent/50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[12px] font-bold text-primary">
                  <Users size={14} aria-hidden />Group order · {group.code}
                </p>
                <h1 className="mt-1 text-title font-extrabold tracking-tight">{group.restaurant_name}</h1>
                <p className="mt-0.5 text-meta text-muted-foreground">Hosted by {group.host_name}</p>
              </div>
              <Button type="button" variant="outline" onClick={copyLink} className="h-10 rounded-xl font-bold">
                {copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Link copied!" : "Share link"}
              </Button>
            </div>

            {!group.merged && (
              <label className="mt-4 block text-meta font-semibold">
                Your name
                <Input className="mt-1.5 h-10 rounded-xl bg-background" value={guest}
                  onChange={(e) => setGuest(e.target.value)} placeholder="e.g. Rahul" />
              </label>
            )}
          </section>

          <section className="mt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-name font-bold">Everyone&apos;s picks ({group.items.reduce((s, i) => s + i.qty, 0)})</h2>
              <span className="font-bold text-primary tabular-nums">{rupees(group.total)}</span>
            </div>
            {group.items.length === 0 ? (
              <p className="mt-2 text-meta text-muted-foreground">No dishes added yet — share the link or add one below.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card px-4">
                {group.items.map((item, idx) => (
                  <li key={`${item.guest}-${item.dish_id}-${idx}`} className="flex items-center justify-between py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <DietMark type={item.veg_type} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{item.qty} × {item.name}</p>
                        <p className="text-[12px] text-muted-foreground">Added by {item.guest}</p>
                      </div>
                    </div>
                    <span className="font-semibold tabular-nums">{rupees(item.price * item.qty)}</span>
                  </li>
                ))}
              </ul>
            )}

            {isHost && !group.merged && group.items.length > 0 && (
              <Button type="button" onClick={() => void merge()} disabled={merging}
                className="mt-4 h-12 w-full rounded-xl font-extrabold">
                <ShoppingBag size={17} aria-hidden />
                {merging ? "Merging into your cart…" : `Merge into my cart (${rupees(group.total)})`}
              </Button>
            )}
            {group.merged && (
              <p className="mt-4 rounded-xl bg-card px-4 py-3 text-meta font-semibold text-rating">
                Merged into {group.host_name}&apos;s cart!
              </p>
            )}
          </section>

          {!group.merged && (
            <section className="mt-8">
              <h2 className="text-name font-bold">Add from {group.restaurant_name}</h2>
              <ul className="mt-3 divide-y divide-border">
                {group.menu.map((dish) => (
                  <li key={dish.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <DietMark type={dish.veg_type} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{dish.name}</p>
                        <p className="text-meta text-muted-foreground">{rupees(dish.price)}</p>
                      </div>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={() => void addDish(dish.id)}
                      className="h-9 rounded-full px-3.5 font-bold text-primary">
                      <Plus size={14} aria-hidden />Add
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
