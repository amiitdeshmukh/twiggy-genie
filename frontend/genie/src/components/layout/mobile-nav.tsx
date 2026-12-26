"use client";

import { motion } from "motion/react";
import { NAV_ITEMS, type Tab } from "@/components/layout/app-header";

export function MobileNav({ activeTab, cartCount, onNavigate }: {
  activeTab: Tab | null;
  cartCount: number;
  onNavigate: (tab: Tab) => void;
}) {
  return (
    <nav aria-label="Main" className="relative flex shrink-0 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] in-data-keyboard:hidden lg:hidden">
      {NAV_ITEMS.map(([key, Icon, label]) => {
        const active = activeTab === key;
        if (key === "genie") {
          return (
            <button key={key} type="button" aria-current={active ? "page" : undefined} onClick={() => onNavigate(key)}
              className="m-1.5 flex flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl bg-primary text-[11.5px] font-extrabold text-primary-foreground">
              <Icon size={25} aria-hidden />
              Ask Genie
            </button>
          );
        }
        return (
          <button key={key} type="button" aria-current={active ? "page" : undefined}
            aria-label={key === "cart" ? `Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}` : label}
            onClick={() => onNavigate(key)}
            className={`relative flex flex-1 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-semibold ${active ? "text-primary" : "text-muted-foreground"}`}>
            {active && (
              <motion.span layoutId="nav-mark" aria-hidden
                className="absolute top-0 h-[3px] w-8 rounded-b-full bg-primary"
                transition={{ type: "spring", stiffness: 500, damping: 38 }} />
            )}
            <span className="flex flex-col items-center gap-1">
              <span className="relative">
                <Icon size={23} aria-hidden strokeWidth={active ? 2.1 : 1.7}
                  fill={active ? "currentColor" : "none"} fillOpacity={0.25} />
                {key === "cart" && cartCount > 0 && (
                  <motion.span key={cartCount} initial={{ scale: 0.4 }} animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 600, damping: 20 }}
                    className="absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full bg-primary px-0.5 text-[10px] leading-4 font-bold text-primary-foreground tabular-nums">
                    {cartCount}
                  </motion.span>
                )}
              </span>
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
