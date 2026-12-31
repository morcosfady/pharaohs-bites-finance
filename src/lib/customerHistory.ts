import { differenceInCalendarDays, parseISO } from "date-fns";
import type { Order } from "./types";
import { sum, toCents } from "./money";
import { REVENUE_STATUSES } from "./metrics";

export const phoneKey = (p: string | null | undefined) => { const d = (p ?? "").replace(/\D/g, ""); return d.length >= 10 ? d.slice(-10) : ""; };

/** Every order of one person: same customer record, or the same phone number (one person can have two records). Newest first. */
export function ordersOf(orders: Order[], who: { customer_id?: string | null; phone?: string | null }): Order[] {
  const p = phoneKey(who.phone);
  return orders.filter((o) => (!!who.customer_id && o.customer_id === who.customer_id) || (!!p && phoneKey(o.customer_phone) === p))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Totals count confirmed orders only; `spent` is what the customer really paid (tax, delivery and tip in, refunds out). */
export function customerStats(mine: Order[], now = new Date()) {
  const sales = mine.filter((o) => REVENUE_STATUSES.includes(o.status));
  const spent = sum(sales.map((o) => toCents(o.amount_paid) - toCents(o.amount_refunded)));
  const dishes = new Map<string, number>();
  for (const o of sales) for (const i of o.order_items ?? []) dishes.set(i.product_name, (dishes.get(i.product_name) ?? 0) + i.quantity);
  const last = sales[0]?.created_at ?? null;
  return {
    count: sales.length, spent, average: sales.length ? Math.round(spent / sales.length) : 0,
    first: sales[sales.length - 1]?.created_at ?? null, last,
    daysSince: last ? Math.max(0, differenceInCalendarDays(now, parseISO(last))) : null,
    top: [...dishes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, qty]) => ({ name, qty })),
  };
}
