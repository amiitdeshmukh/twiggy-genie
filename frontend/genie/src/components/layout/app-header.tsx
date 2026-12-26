"use client";

import Link from "next/link";
import { House, LogOut, MapPin, ReceiptText, ShoppingBag } from "lucide-react";
import { motion } from "motion/react";
import { GenieGlyph } from "@/components/food/genie-glyph";
import { Wordmark } from "@/components/screens/login";
import { Button } from "@/components/ui/button";
import type { Address } from "@/lib/api";

export type Tab = "home" | "genie" | "orders" | "cart";

export const NAV_ITEMS = [
  ["home", House, "Home"],
  ["genie", GenieGlyph, "Genie"],
  ["orders", ReceiptText, "Orders"],
  ["cart", ShoppingBag, "Cart"],
] as const;

export function AppHeader({ address, userName, activeTab, cartCount, onNavigate, onLogout }: {
  address: Address | null | undefined;
  userName: string;
  activeTab: Tab | null;
  cartCount: number;
  onNavigate: (tab: Tab) => void;
  onLogout: () => void;
}) {
  return (
    <header className="z-20 shrink-0 bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 lg:h-20">
        <Wordmark compact />
        <p className="flex min-w-0 max-w-48 items-center gap-1.5 leading-tight sm:max-w-56">
          <MapPin size={18} className="shrink-0 text-primary" aria-hidden />
          <span className="min-w-0">
            <span className="block text-meta font-bold">{address ? address.label : "Delivery"}</span>
            <span className="block truncate text-[11.5px] text-muted-foreground lg:text-[13px]">
              {address ? `${address.line}, ${address.city}` : address === null ? "No saved address" : "Loading…"}
            </span>
          </span>
        </p>
        <nav aria-label="Main" className="ml-4 hidden shrink-0 items-center gap-1 lg:flex">
          {NAV_ITEMS.map(([key, , label]) => {
            const active = activeTab === key;
            return (
              <button key={key} type="button" aria-current={active ? "page" : undefined}
                onClick={() => onNavigate(key)}
                className={key === "genie"
                  ? "mx-1 flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-body font-bold whitespace-nowrap text-primary-foreground"
                  : `relative shrink-0 rounded-full px-3.5 py-2 text-body font-semibold whitespace-nowrap ${active ? "text-primary" : "text-muted-foreground"}`}>
                {key === "genie" && <GenieGlyph size={18} />}
                {active && key !== "genie" && (
                  <motion.span layoutId="top-nav-pill" aria-hidden className="absolute inset-0 rounded-full bg-accent"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                )}
                <span className="relative">
                  {key === "genie" ? "Ask Genie" : label}{key === "cart" && cartCount > 0 ? ` (${cartCount})` : ""}
                </span>
              </button>
            );
          })}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Link href="/group" className="rounded-full px-2.5 py-1.5 text-meta font-semibold text-primary hover:bg-muted">
            Group
          </Link>
          <Link href="/connect" className="rounded-full px-2.5 py-1.5 text-meta font-medium text-muted-foreground hover:bg-muted">
            Connect
          </Link>
          <Button variant="ghost" size="icon-sm" className="rounded-full text-muted-foreground"
            aria-label="Log out" title={`Log out ${userName}`} onClick={onLogout}>
            <LogOut />
          </Button>
        </div>
      </div>
    </header>
  );
}
