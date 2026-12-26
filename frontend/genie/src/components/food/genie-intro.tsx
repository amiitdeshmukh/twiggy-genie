"use client";

import { Heart, Link2, Mic, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

const FEATURES = [
  { icon: Mic, title: "Voice ordering", detail: "Speak naturally in English or Hinglish" },
  { icon: Sparkles, title: "Remembers your taste", detail: "Your favourites, diet & past orders" },
  { icon: Heart, title: "Matches your mood", detail: "Finds the right food for how you feel" },
  { icon: Link2, title: "Connects to Claude & ChatGPT", detail: "Order straight from any AI assistant" },
] as const;

const STEP_MS = 1450;
const SEEN_KEY = "twiggy-genie-intro-seen";

export function GenieIntro({ dismiss }: { dismiss: boolean }) {
  const [index, setIndex] = useState<number>(() => {
    if (typeof window === "undefined") return -1;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return -1;
    try {
      if (sessionStorage.getItem(SEEN_KEY)) return -1;
      sessionStorage.setItem(SEEN_KEY, "1");
      return 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (dismiss || index < 0) return;
    const timer = setTimeout(() => {
      setIndex((current) => (current + 1 < FEATURES.length ? current + 1 : -1));
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [index, dismiss]);

  const active = !dismiss && index >= 0;
  const current = active ? FEATURES[index] : null;
  const Icon = current?.icon;

  return (
    <AnimatePresence initial={false}>
      {active && current && Icon && (
        <motion.div
          key="genie-intro"
          initial={{ opacity: 0, height: 0, marginTop: 0 }}
          animate={{ opacity: 1, height: "auto", marginTop: 12 }}
          exit={{ opacity: 0, height: 0, marginTop: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className="mx-auto max-w-xl rounded-2xl border border-primary/25 bg-background/75 px-4 py-3 text-left backdrop-blur-xs sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1 overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current.title}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-center gap-3"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                      <Icon size={16} aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-bold text-foreground sm:text-[14px]">
                        {current.title}
                      </p>
                      <p className="truncate text-[12px] text-muted-foreground sm:text-[12.5px]">
                        {current.detail}
                      </p>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
              <button
                type="button"
                onClick={() => setIndex(-1)}
                className="shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
              >
                Skip
              </button>
            </div>
            {/* Subtle progress dots */}
            <div className="mt-2.5 flex gap-1.5" aria-hidden>
              {FEATURES.map((item, i) => (
                <span key={item.title} className="h-[2px] flex-1 overflow-hidden rounded-full bg-border">
                  <motion.span
                    className="block h-full bg-primary"
                    initial={{ width: i < index ? "100%" : "0%" }}
                    animate={{ width: i < index ? "100%" : i === index ? "100%" : "0%" }}
                    transition={{ duration: i === index ? STEP_MS / 1000 : 0.2, ease: "linear" }}
                  />
                </span>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
