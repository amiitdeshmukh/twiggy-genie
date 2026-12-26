"use client";

import { ChevronUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { rupees, type Cart } from "@/lib/api";

export function CartBar({ show, count, cart, onViewCart }: {
  show: boolean;
  count: number;
  cart: Cart | null;
  onViewCart: () => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div key="cart-bar" className="shrink-0 overflow-hidden bg-background px-4 in-data-keyboard:hidden"
          initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}>
          <div className="mx-auto max-w-6xl py-2">
            <Button onClick={onViewCart}
              className="h-12 w-full justify-between rounded-md px-5 text-[14.5px] font-bold">
              <motion.span key={count} className="tabular-nums" initial={{ scale: 1.12 }}
                animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
                {count} {count === 1 ? "item" : "items"}
                {cart && cart.items.reduce((n, i) => n + i.qty, 0) === count ? ` · ${rupees(cart.totals.total)}` : ""}
              </motion.span>
              <span className="flex items-center gap-1">View cart <ChevronUp aria-hidden /></span>
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
