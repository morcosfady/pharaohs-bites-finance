/* Sales-tax periods shared by the Sales Tax page (full detail) and the Taxes page (short summary). */
import { startOfMonth, endOfMonth, startOfQuarter, endOfQuarter, subMonths, subQuarters, format } from "date-fns";
import { toCents, sum } from "./money";
import { REVENUE_STATUSES } from "./metrics";
import { toInputDate } from "./dates";
import type { OrderFinancial, TaxSettings } from "./types";

/** Tax detail of one period. Tips are a pass-through to the driver and never appear here. */
export type PeriodRow = {
  start: Date; end: Date; label: string; orders: number;
  sales: number; taxable: number; exempt: number; itemTax: number; deliveryTax: number; collected: number; refundedTax: number; manual: number; liability: number;
  saved?: { filed_at: string | null };
};

export function periodRows(kind: "month" | "quarter", count: number, fin: OrderFinancial[], refunds: { voided_at: string | null; refunded_at: string; tax_portion: number | string }[], adj: { adjusted_on: string; amount: number | string }[], saved: { period_start: string; period_end: string; filed_at: string | null }[]): PeriodRow[] {
  const now = new Date(); const out: PeriodRow[] = [];
  for (let i = 0; i < count; i++) {
    const d = kind === "month" ? subMonths(now, i) : subQuarters(now, i);
    const start = kind === "month" ? startOfMonth(d) : startOfQuarter(d), end = kind === "month" ? endOfMonth(d) : endOfQuarter(d);
    const lbl = kind === "month" ? format(d, "MMMM yyyy") : `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`;
    const os = fin.filter((o) => REVENUE_STATUSES.includes(o.status) && new Date(o.created_at) >= start && new Date(o.created_at) <= end);
    const sales = sum(os.map((o) => toCents(o.net_product_sales)));
    const taxable = sum(os.map((o) => Number(o.taxable_subtotal_cents ?? 0)));
    const itemTax = sum(os.map((o) => Number(o.item_tax_cents ?? 0)));
    const deliveryTax = sum(os.map((o) => Number(o.delivery_tax_cents ?? 0)));
    const collected = sum(os.map((o) => toCents(o.tax_amount)));
    const refundedTax = sum(refunds.filter((r) => !r.voided_at && new Date(r.refunded_at) >= start && new Date(r.refunded_at) <= end).map((r) => toCents(r.tax_portion)));
    const manual = sum(adj.filter((a) => new Date(a.adjusted_on) >= start && new Date(a.adjusted_on) <= end).map((a) => toCents(a.amount)));
    out.push({ start, end, label: lbl, orders: os.length, sales, taxable, exempt: sales - taxable, itemTax, deliveryTax, collected, refundedTax, manual, liability: collected - refundedTax + manual,
      saved: saved.find((x) => x.period_start === toInputDate(start) && x.period_end === toInputDate(end)) });
  }
  return out;
}

type OrderLike = { status: OrderFinancial["status"]; created_at: string; tax_cents?: number | string | null; tax_amount: number | string; discount: number | string; delivery_fee: number | string; order_items?: { line_total: number | string; tax_status?: string | null; product_id: string | null }[] };

/** Orders placed from the permit's first business date until the website charged tax had no tax on them.
 *  Estimated here only (the orders themselves are never changed): taxable dishes x the rate, plus delivery per the mode. */
export function taxNotCollected(orders: OrderLike[], products: { id: string; tax_status: string }[], s: TaxSettings | undefined) {
  if (!s) return { count: 0, taxable: 0, tax: 0 };
  const rate = Number(s.default_tax_rate), bp = Math.round(rate * 10000);
  const taxStatus = new Map((products).map((p) => [p.id, p.tax_status]));
  const since = new Date(s.tax_start_date + "T00:00:00");
  let count = 0, taxable = 0, tax = 0;
  for (const o of orders) {
    if (!REVENUE_STATUSES.includes(o.status) || new Date(o.created_at) < since || Number(o.tax_cents ?? 0) > 0 || toCents(o.tax_amount) > 0) continue;
    const items = o.order_items ?? [];
    const sub = sum(items.map((i) => toCents(i.line_total)));
    const tx = sum(items.filter((i) => (i.tax_status ?? taxStatus.get(i.product_id ?? "") ?? "review") !== "exempt").map((i) => toCents(i.line_total)));
    if (tx <= 0) continue;
    const disc = Math.min(toCents(o.discount), sub);
    const netTx = Math.max(0, tx - (sub > 0 ? Math.round(disc * tx / sub) : 0)), netSub = Math.max(0, sub - disc);
    const itemTax = Math.round(netTx * bp / 10000);
    const fee = toCents(o.delivery_fee);
    const delTax = fee > 0 && netTx > 0 ? (s.tax_delivery_mode === "all" ? Math.round(fee * bp / 10000) : s.tax_delivery_mode === "proportional" && netSub > 0 ? Math.round(fee * bp * netTx / (10000 * netSub)) : 0) : 0;
    count++; taxable += netTx; tax += itemTax + delTax;
  }
  return { count, taxable, tax };
}

/** Texas returns are due on the 20th of the month after the period (a weekend moves to Monday). */
export function salesTaxDue(periodEnd: Date, frequency: TaxSettings["filing_frequency"]): Date {
  const d = frequency === "annual" ? new Date(periodEnd.getFullYear() + 1, 0, 20) : new Date(periodEnd.getFullYear(), periodEnd.getMonth() + 1, 20);
  if (d.getDay() === 6) d.setDate(22); else if (d.getDay() === 0) d.setDate(21);
  return d;
}
