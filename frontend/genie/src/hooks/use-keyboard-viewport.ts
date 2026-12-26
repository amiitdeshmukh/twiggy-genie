"use client";

import { useEffect } from "react";

/* The iOS keyboard covers the page instead of resizing it, so the app shell
   tracks visualViewport height/offset and hides bottom chrome while typing. */
export function useKeyboardViewport() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const fit = () => {
      if (viewport.scale > 1.01) return; // leave pinch-zoom alone
      const opened = root.clientHeight - viewport.height > 150;
      const justOpened = opened && !root.hasAttribute("data-keyboard");
      root.style.setProperty("--app-height", `${viewport.height}px`);
      root.style.setProperty("--app-top", `${viewport.offsetTop}px`);
      root.toggleAttribute("data-keyboard", opened);
      if (justOpened) document.activeElement?.scrollIntoView({ block: "nearest" });
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      root.removeAttribute("data-keyboard");
    };
  }, []);
}
