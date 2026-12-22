/* Sales tab: sales by week / month / year.
   Owner rule (2026-12-22): "Sales" on this tab is everything the customer paid, the order total
   (dishes - discount + delivery fee + sales tax + tip), minus refunds (full amount) on the day
   they were refunded. Home's food-sales KPIs are unchanged.
   Buckets are in the browser's local time (Dallas for the owner), weeks start Monday,
   the same as the "This week" preset. Empty periods are filled with zeros. */
import { startOfWeek, startOfMonth, startOfYear, addWeeks, addMonths, addYears, format, getDay } from "date-fns";
import { REVENUE_STATUSES } from "./metrics";
import { toCents } from "./money";
import type { OrderFinancial, Refund } from "./types";

export type Period = "week" | "month" | "year";

export interface Bucket {
  key: string; label: string; start: Date; end: Date;
  sales: number; orders: number; aov: number; delivery: number; pickup: number;
  newCustomers: number; returning: number; partial: boolean;
}

const WK = { weekStartsOn: 1 as const };
export function periodStart(d: Date, p: Period): Date {
  return p === "week" ? startOfWeek(d, WK) : p === "month" ? startOfMonth(d) : startOfYear(d);
}
function next(d: Date, p: Period, n = 1): Date {
  return p === "week" ? addWeeks(d, n) : p === "month" ? addMonths(d, n) : addYears(d, n);
}
function keyOf(d: Date, p: Period): string { return format(periodStart(d, p), "yyyy-MM-dd"); }
function labelOf(d: Date, p: Period): string { return p === "week" ? format(d, "MMM d") : p === "month" ? format(d, "MMM yy") : format(d, "yyyy"); }

export function orderSales(o: Pick<OrderFinancial, "total">): number {
  return toCents(o.total);
}
/** A refund comes off the Sales tab in full (tax included), matching orderSales. */
export function refundSales(r: Pick<Refund, "amount">): number { return toCents(r.amount); }
export function isRevenue(o: Pick<OrderFinancial, "status" | "deleted_at">): boolean {
  return !o.deleted_at && REVENUE_STATUSES.includes(o.status);
}
export function customerKey(o: Pick<OrderFinancial, "customer_id" | "customer_phone" | "customer_name">): string {
  return o.customer_id ?? (o.customer_phone ? "p:" + o.customer_phone.replace(/\D/g, "") : "n:" + (o.customer_name ?? "").trim().toLowerCase());
}

/** `count` periods ending with the one that contains `now`, oldest first, zero-filled. */
export function buildBuckets(orders: OrderFinancial[], refunds: Refund[], p: Period, now: Date, count: number): Bucket[] {
  const first = periodStart(now, p);
  const out: Bucket[] = [];
  const byKey = new Map<string, Bucket>();
  for (let i = count - 1; i >= 0; i--) {
    const start = next(first, p, -i);
    const b: Bucket = { key: format(start, "yyyy-MM-dd"), label: labelOf(start, p), start, end: next(start, p), sales: 0, orders: 0, aov: 0, delivery: 0, pickup: 0, newCustomers: 0, returning: 0, partial: i === 0 };
    out.push(b); byKey.set(b.key, b);
  }
  const rev = orders.filter(isRevenue).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const seen = new Set<string>();
  const seenIn = new Map<string, Set<string>>();
  for (const o of rev) {
    const id = customerKey(o);
    const isNew = !seen.has(id);
    seen.add(id);
    const b = byKey.get(keyOf(new Date(o.created_at), p));
    if (!b) continue;
    b.sales += orderSales(o);
    b.orders += 1;
    if (o.delivery_method === "pickup") b.pickup += 1; else b.delivery += 1;
    const s = seenIn.get(b.key) ?? new Set<string>();
    if (!s.has(id)) { s.add(id); if (isNew) b.newCustomers += 1; else b.returning += 1; }
    seenIn.set(b.key, s);
  }
  for (const r of refunds) {
    if (r.voided_at) continue;
    const b = byKey.get(keyOf(new Date(r.refunded_at), p));
    if (b) b.sales -= refundSales(r);
  }
  for (const b of out) b.aov = b.orders ? Math.round(b.sales / b.orders) : 0;
  return out;
}

/** How many periods to show: 12 weeks, 12 months, or every year since the first order (at least 2). */
export function defaultCount(orders: OrderFinancial[], p: Period, now: Date): number {
  if (p !== "year") return 12;
  const firstYear = orders.filter(isRevenue).reduce((y, o) => Math.min(y, new Date(o.created_at).getFullYear()), now.getFullYear());
  return Math.max(2, now.getFullYear() - firstYear + 1);
}

/** Sales per month for one calendar year (12 points), for the Year view's line. */
export function monthsOfYear(orders: OrderFinancial[], refunds: Refund[], year: number): number[] {
  const m = new Array(12).fill(0);
  for (const o of orders) { const d = new Date(o.created_at); if (isRevenue(o) && d.getFullYear() === year) m[d.getMonth()] += orderSales(o); }
  for (const r of refunds) { const d = new Date(r.refunded_at); if (!r.voided_at && d.getFullYear() === year) m[d.getMonth()] -= refundSales(r); }
  return m;
}

/** Sales and orders by weekday (Mon..Sun) over the given orders. */
export function byWeekday(orders: OrderFinancial[]): { day: string; sales: number; orders: number }[] {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const out = names.map((day) => ({ day, sales: 0, orders: 0 }));
  for (const o of orders) { if (!isRevenue(o)) continue; const i = (getDay(new Date(o.created_at)) + 6) % 7; out[i].sales += orderSales(o); out[i].orders += 1; }
  return out;
}
