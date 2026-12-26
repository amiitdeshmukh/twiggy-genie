"use client";

import { Heart, Link2, Mic, Sparkles, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { GenieGlyph } from "@/components/food/genie-glyph";

const BEATS = [
  {
    icon: Mic,
    kicker: "Voice ordering",
    lead: "Just say",
    accent: "what you’re craving.",
    sub: "Speak naturally in English or Hinglish — hands-free.",
  },
  {
    icon: Sparkles,
    kicker: "Persistent memory",
    lead: "Remembers",
    accent: "your taste.",
    sub: "Your favourites, diet, allergies and past orders.",
  },
  {
    icon: Heart,
    kicker: "Mood aware",
    lead: "Matches",
    accent: "how you feel.",
    sub: "From late-night comfort food to a light Jain lunch.",
  },
  {
    icon: Users,
    kicker: "Group orders",
    lead: "Order together",
    accent: "with one link.",
    sub: "Friends add their picks — you check out once.",
  },
  {
    icon: Link2,
    kicker: "Open MCP · OAuth 2.1",
    lead: "Order inside",
    accent: "Claude & ChatGPT.",
    sub: "Connect in one tap — zero tokens, zero setup.",
  },
] as const;

const BEAT_MS = 1450;

export function GenieShowcase({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (index + 1 < BEATS.length) setIndex(index + 1);
      else onDone();
    }, BEAT_MS);
    return () => clearTimeout(timer);
  }, [index, onDone]);

  const beat = BEATS[index];
  const Icon = beat.icon;

  return (
    <motion.div
      key="genie-showcase"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="relative py-2 text-center sm:py-3"
    >
      <button
        type="button"
        onClick={onDone}
        className="absolute top-0 right-0 z-10 rounded-full px-3 py-1 text-[12px] font-bold text-muted-foreground transition-colors hover:bg-background/50 hover:text-foreground"
      >
        Skip
      </button>

      <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-center">
        {/* Genie emblem — glides into the compact pill mark */}
        <motion.div
          layoutId="genie-emblem"
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}
          className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground sm:size-12"
        >
          <GenieGlyph size={24} />
        </motion.div>

        {/* Bold Keynote-style beat transition */}
        <div className="mt-3.5 min-h-[6.5rem] w-full sm:mt-4 sm:min-h-[7rem]">
          <AnimatePresence mode="wait">
            <motion.div
              key={beat.kicker}
              initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -12, filter: "blur(4px)" }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-background/70 px-3 py-0.5 text-[11.5px] font-bold tracking-wide text-primary">
                <Icon size={12} aria-hidden />
                {beat.kicker}
              </span>
              <h1 className="mt-2.5 text-display leading-[1.08] font-extrabold tracking-tight text-foreground">
                {beat.lead} <span className="text-primary">{beat.accent}</span>
              </h1>
              <p className="mt-1.5 max-w-md text-body text-muted-foreground">
                {beat.sub}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* 4-segment progress track */}
        <div className="mt-3.5 flex w-full max-w-xs gap-2 sm:mt-4" aria-hidden>
          {BEATS.map((item, i) => (
            <span key={item.kicker} className="h-1 flex-1 overflow-hidden rounded-full bg-background/60">
              <motion.span
                className="block h-full rounded-full bg-primary"
                initial={{ width: i < index ? "100%" : "0%" }}
                animate={{ width: i <= index ? "100%" : "0%" }}
                transition={{ duration: i === index ? BEAT_MS / 1000 : 0.2, ease: "linear" }}
              />
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
