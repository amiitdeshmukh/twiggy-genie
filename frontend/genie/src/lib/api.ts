import { retrying } from "@/lib/retry";

// Whole rupees stay clean (₹286); paise always two digits (₹300.30).
const whole = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
});
const paise = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2,
});
export const rupees = (amount: number) =>
  (Number.isInteger(amount) ? whole : paise).format(amount);

export type Session = {
  token: string;
  user: { id: string; name: string; email: string };
};

export type Cart = {
  restaurant_id?: string | null;
  restaurant_name: string | null;
  items: { id: string; name: string; price?: number; qty: number; line_total: number; veg_type: string }[];
  coupon: string | null;
  totals: { subtotal: number; discount: number; delivery_fee: number; gst: number; total: number };
};

export type Address = { id: string; label: string; line: string; city: string; pincode: string };
export type Order = Cart & { id: string; address: Address; placed_at: number; eta_mins: number };
export type Tracking = {
  status: "PLACED" | "ACCEPTED" | "CONFIRMED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  eta_mins: number;
  timeline: { status: Tracking["status"]; at: number }[];
};

export function billingRows(totals: Cart["totals"]) {
  return [
    ["Subtotal", totals.subtotal],
    ...(totals.discount > 0 ? [["Discount", -totals.discount] as const] : []),
    ["Delivery", totals.delivery_fee],
    ["GST", totals.gst],
  ] as const;
}

export function orderId(value: unknown) {
  return typeof value === "string" && /^ORD[A-Z0-9]+$/.test(value) ? value : undefined;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

type ApiOptions = RequestInit & { retry?: boolean };

export async function api<T>(path: string, options: ApiOptions = {}, token?: string): Promise<T> {
  const { retry, signal, ...rest } = options;
  const once = async (attemptSignal: AbortSignal): Promise<T> => {
    const headers = new Headers(rest.headers);
    if (rest.body) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const held = AbortSignal.any([attemptSignal, AbortSignal.timeout(60_000)]);
    const response = await fetch(`/api/twiggy${path}`, { ...rest, headers, cache: "no-store", signal: held });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      throw new ApiError(data?.error?.message ?? "Couldn’t reach Twiggy. Try again.", response.status);
    }
    return data;
  };
  return retry ? retrying(once, signal ?? undefined) : once(signal ?? new AbortController().signal);
}

/* MCP tool errors arrive as "Error executing tool apply_coupon: …" — never
   show that plumbing to a hungry human. */
export function humanError(error: unknown, fallback = "Something went wrong. Try again.") {
  const message = error instanceof Error ? error.message : "";
  const clean = message.replace(/^Error executing tool \w+: /, "").trim();
  if (/already used|already redeemed/i.test(clean)) {
    return "That coupon is already used on this account. Try another code.";
  }
  if (/different restaurant|another restaurant/i.test(clean)) {
    return "Your cart has dishes from another restaurant. Clear it first, then add this.";
  }
  return clean || fallback;
}
