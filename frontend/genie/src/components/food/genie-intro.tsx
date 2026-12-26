"use client";

import { Heart, Link2, Mic, Sparkles } from "lucide-react";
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
    icon: Link2,
    kicker: "Open MCP · OAuth 2.1",
    lead: "Order inside",
    accent: "Claude & ChatGPT.",
    sub: "Connect in one tap — zero tokens, zero setup.",
  },
] as const;

const BEAT_MS = 1650;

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
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97, filter: "blur(6px)" }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden py-5 text-center sm:py-8"
    >
      {/* Subtle warm ambient amber glow behind the emblem */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 -z-0 size-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/18 blur-3xl sm:size-72"
        animate={{ scale: [0.92, 1.12, 0.92], opacity: [0.55, 0.9, 0.55] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
      />

      <button
        type="button"
        onClick={onDone}
        className="absolute top-0 right-0 z-10 rounded-full px-3 py-1 text-[12px] font-bold text-muted-foreground transition-colors hover:bg-background/50 hover:text-foreground"
      >
        Skip
      </button>

      <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-center">
        {/* Breathing Genie emblem — shares layoutId to glide into the compact pill mark */}
        <motion.div
          layoutId="genie-emblem"
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 26 }}
          className="grid size-13 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_0_32px_rgba(255,181,46,0.35)] sm:size-15"
        >
          <GenieGlyph size={30} />
        </motion.div>

        {/* Bold Keynote-style beat transition */}
        <div className="mt-5 min-h-[7.5rem] w-full sm:mt-6 sm:min-h-[8.5rem]">
          <AnimatePresence mode="wait">
            <motion.div
              key={beat.kicker}
              initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -14, filter: "blur(6px)" }}
              transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center"
            >
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-background/70 px-3 py-1 text-[12px] font-bold tracking-wide text-primary">
                <Icon size={13} aria-hidden />
                {beat.kicker}
              </span>
              <h1 className="mt-3 text-display leading-[1.08] font-extrabold tracking-tight text-foreground">
                {beat.lead} <span className="text-primary">{beat.accent}</span>
              </h1>
              <p className="mt-2.5 max-w-md text-body text-muted-foreground">
                {beat.sub}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* 4-segment progress track */}
        <div className="mt-5 flex w-full max-w-xs gap-2 sm:mt-6" aria-hidden>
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
