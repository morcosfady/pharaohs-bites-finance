import type { Order } from "./types";

/** A website checkout that was started and never paid. It is saved the moment the customer reaches the card page, so it is
 *  NOT an order: nothing to cook, no money, no alert was sent. When the card goes through it turns "confirmed" by itself.
 *  The hooks leave these out of every order list and total (owner, 2026-12-25: one showed as a second order). */
export function isUnfinishedCheckout(o: { source?: string | null; status: string; payment_status: string }): boolean {
  return o.source === "website" && o.status === "pending_whatsapp_confirmation" && o.payment_status === "unpaid";
}

const phone = (s: string) => s.replace(/\D/g, "").slice(-10);
/** Unfinished checkouts worth a message: from the last 14 days, older than 30 minutes, one per phone, and only when that
 *  phone has no real order placed after it (then the customer simply tried again and paid). */
export function worthFollowUp(all: Order[], now = Date.now()): Order[] {
  const seen = new Set<string>();
  return [...all].sort((a, b) => b.created_at.localeCompare(a.created_at)).filter((o) => {
    const age = now - new Date(o.created_at).getTime(), p = phone(o.customer_phone);
    if (!isUnfinishedCheckout(o) || age < 30 * 60_000 || age > 14 * 86_400_000 || seen.has(p)) return false;
    if (all.some((x) => !isUnfinishedCheckout(x) && x.status !== "cancelled" && phone(x.customer_phone) === p && x.created_at > o.created_at)) return false;
    seen.add(p); return true;
  });
}
