import { useCallback, useSyncExternalStore } from "react";
import type { Session } from "./api";

const sessionKey = "twiggy-session";

function readSession() {
  try {
    return localStorage.getItem(sessionKey);
  } catch {
    return null;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function saveSession(session: Session | null) {
  if (session) localStorage.setItem(sessionKey, JSON.stringify(session));
  else localStorage.removeItem(sessionKey);
  window.dispatchEvent(new Event("storage"));
}

export const logout = () => saveSession(null);

export function useSession() {
  const stored = useSyncExternalStore(subscribe, readSession, () => null);
  const expire = useCallback(() => { if (readSession() === stored) logout(); }, [stored]);
  let session: Session | null = null;
  if (stored) {
    try {
      const data = JSON.parse(stored);
      if (typeof data?.token === "string" && typeof data.user?.name === "string") session = data;
    } catch {
      // A malformed demo session can be replaced by signing in.
    }
  }
  return { session, expire };
}
