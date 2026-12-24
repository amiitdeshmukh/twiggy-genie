"use client";

/* Engaging status while Genie works: phrases tied to the real tool state,
   rotating ~1.2s with a crossfade. Never claims progress that isn't real —
   search phrases only while searching, menu phrases only while reading menus. */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Tool } from "@/lib/chat";

function phrases(message: string, tools: Tool[]): string[] {
  const running = [...tools].reverse().find((tool) => tool.result === undefined) ?? tools.at(-1);
  const cuisine = typeof running?.args?.cuisine === "string" ? running.args.cuisine : "";
  switch (running?.name) {
    case "search_restaurants":
      return [
        cuisine ? `Scanning ${cuisine} places near Aundh…` : "Scanning places near Aundh…",
        "Checking ratings & delivery times…",
        "Shortlisting the good ones…",
      ];
    case "get_menu":
      return ["Reading the menu…", "Checking dish prices…", "Picking what fits…"];
    case "add_to_cart":
    case "update_cart_item":
    case "remove_from_cart":
      return ["Updating your cart…", "Rechecking the total…"];
    case "apply_coupon":
      return ["Trying that coupon…", "Rechecking your savings…"];
    case "view_cart":
      return ["Peeking into your cart…"];
    case "list_addresses":
      return ["Finding your addresses…"];
    case "track_order":
      return ["Checking on your order…", "Asking the kitchen…"];
    default: {
      const craving = message.toLowerCase();
      if (/sweet|dessert|meetha/.test(craving)) return ["Reading your craving…", "Hunting something sweet…"];
      if (/biryani/.test(craving)) return ["Reading your craving…", "Lining up biryani places…"];
      if (/unhappy|tired|sad|rough|long day/.test(craving))
        return ["Got it — comfort food incoming…", "Finding something that helps…"];
      return ["Reading your craving…", "Thinking about what fits…", "Almost there…"];
    }
  }
}

export function WorkingPhrases({ message, tools, waking }: {
  message: string; tools: Tool[]; waking?: boolean;
}) {
  const list = waking
    ? ["Waking the kitchen…", "First load can take up to a minute…", "Almost there — plating the menu…"]
    : phrases(message, tools);
  const key = list.join("|");
  const [tick, setTick] = useState({ key, index: 0 });
  useEffect(() => {
    const timer = setInterval(() =>
      setTick((value) => ({ key, index: value.key === key ? value.index + 1 : 1 })), 1200);
    return () => clearInterval(timer);
  }, [key]);
  const index = tick.key === key ? tick.index : 0;
  const phrase = list[Math.min(index, list.length - 1)];
  return (
    <p role="status" aria-label="Genie is working" className="flex h-6 items-center gap-2 text-[13.5px] font-medium text-muted-foreground">
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((dot) => (
          <motion.span key={dot} className="size-1.5 rounded-full bg-primary"
            animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.15, ease: "easeInOut" }} />
        ))}
      </span>
      <span className="relative min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={phrase} className="block truncate"
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: "easeOut" }}>
            {phrase}
          </motion.span>
        </AnimatePresence>
      </span>
    </p>
  );
}
