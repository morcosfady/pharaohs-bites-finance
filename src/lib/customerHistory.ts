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

export interface Client { id: string; ids: string[]; name: string; phone: string; email: string; city: string; orders: Order[]; stats: ReturnType<typeof customerStats>; rank: number }

/** One entry per person with at least one confirmed order. Orders that share a customer record or a phone number are the same person. `rank` 1 = ordered the most times (owner, 2026-12-31); a tie goes to who paid more. */
export function clientsOf(orders: Order[], now = new Date()): Client[] {
  const groups: { keys: Set<string>; orders: Order[] }[] = [];
  for (const o of orders) {
    const p = phoneKey(o.customer_phone), keys = [o.customer_id && `c:${o.customer_id}`, p && `p:${p}`].filter(Boolean) as string[];
    if (!keys.length) keys.push(`o:${o.id}`);
    const hit = groups.filter((g) => keys.some((k) => g.keys.has(k)));
    const g = hit[0] ?? { keys: new Set<string>(), orders: [] };
    if (!hit.length) groups.push(g);
    for (const x of hit.slice(1)) { x.keys.forEach((k) => g.keys.add(k)); g.orders.push(...x.orders); groups.splice(groups.indexOf(x), 1); }
    keys.forEach((k) => g.keys.add(k)); g.orders.push(o);
  }
  const list = groups.map((g) => {
    const mine = [...g.orders].sort((a, b) => b.created_at.localeCompare(a.created_at)), n = mine[0];
    const ids = [...new Set(mine.map((o) => o.customer_id ?? o.id))];
    return { id: ids[0], ids, name: n.customer_name, phone: n.customer_phone, email: n.customer_email ?? "", city: mine.find((o) => o.address_city)?.address_city ?? "", orders: mine, stats: customerStats(mine, now), rank: 0 };
  }).filter((c) => c.stats.count > 0).sort((a, b) => b.stats.count - a.stats.count || b.stats.spent - a.stats.spent);
  list.forEach((c, i) => { c.rank = i + 1; });
  return list;
}
