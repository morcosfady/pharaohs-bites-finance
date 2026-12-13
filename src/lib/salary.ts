/* Salary tab: splits the estimated net profit (same number as Home's Profit)
   between the two people who run Pharaoh's Bites. Computed live, never stored.
   A loss is split the same way and shown as "nothing to pay out". */
import { computeKpis } from "./metrics";
import type { OrderFinancial, Expense, Payment, Refund } from "./types";

export const PEOPLE = [
  { key: "fady", name: "Fady", share: 0.6, role: "Tech, marketing & operations" },
  { key: "howaida", name: "Howaida", share: 0.4, role: "Owner & head chef" },
] as const;

/** Split profit in cents: Fady gets the rounded 60%, Howaida the rest, so the two always add up exactly. */
export function splitProfit(profit: number): { fady: number; howaida: number } {
  const fady = Math.round(profit * PEOPLE[0].share);
  return { fady, howaida: profit - fady };
}

export interface SalaryData { orders: OrderFinancial[]; expenses: Expense[]; payments: Payment[]; refunds: Refund[]; includeLabor: boolean }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Net profit for [from, to] using the same rules as Home (computeKpis). */
export function profitBetween(d: SalaryData, from: Date, to: Date): { profit: number; sales: number; costs: number; orders: number } {
  const inT = (iso: string) => { const t = new Date(iso).getTime(); return t >= from.getTime() && t <= to.getTime(); };
  const f = ymd(from), t = ymd(to);
  const k = computeKpis({
    orders: d.orders.filter((o) => inT(o.created_at)),
    expenses: d.expenses.filter((e) => e.expense_date >= f && e.expense_date <= t),
    payments: d.payments.filter((p) => inT(p.paid_at)),
    refunds: d.refunds.filter((r) => inT(r.refunded_at)),
    includeLabor: d.includeLabor,
  });
  const income = k.netSales + k.deliveryFees;
  return { profit: k.netProfit, sales: income, costs: income - k.netProfit, orders: k.revenueOrders };
}

/** One row per month of `year` up to `now` (or all 12 for a past year). */
export function monthlyRows(d: SalaryData, year: number, now: Date) {
  const last = year < now.getFullYear() ? 11 : now.getMonth();
  const rows = [];
  for (let m = 0; m <= last; m++) {
    const from = new Date(year, m, 1), to = new Date(year, m + 1, 0, 23, 59, 59, 999);
    const r = profitBetween(d, from, to);
    rows.push({ month: from, ...r, ...splitProfit(r.profit) });
  }
  return rows;
}
