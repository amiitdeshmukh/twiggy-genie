/* Cold-start resilience: Render free tier sleeps; waking takes 30-60s.
   Initial loads retry with backoff for ~85s instead of dying on the first
   timeout/502. Only idempotent reads use this — never mutations. */

function retryable(error: unknown) {
  const status = (error as { status?: unknown })?.status;
  if (typeof status === "number") return status === 408 || status === 429 || status >= 500;
  return true; // network failure, timeout, MCP unavailable
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    }, { once: true });
  });
}

export async function retrying<T>(
  attempt: (signal: AbortSignal) => Promise<T>,
  signal?: AbortSignal,
  budgetMs = 85_000,
): Promise<T> {
  const start = Date.now();
  let delay = 1_000;
  for (;;) {
    try {
      return await attempt(signal ?? new AbortController().signal);
    } catch (error) {
      if (signal?.aborted || !retryable(error) || Date.now() - start + delay > budgetMs) throw error;
      await sleep(delay, signal);
      delay = Math.min(delay * 2, 8_000);
    }
  }
}

/* Ping the backend so Render starts waking before the user needs it.
   Throttled: at most once a minute unless forced. */
let lastWarm = 0;
export function warmBackend(force = false) {
  const now = Date.now();
  if (!force && now - lastWarm < 60_000) return;
  lastWarm = now;
  void fetch("/agent/health", { cache: "no-store" }).catch(() => {});
}
