/* Rough federal estimate for the Taxes page. Same rows as the Tax Pack (expense_tax_view), same income as Home's profit.
   Not tax advice: the owner's whole return (other income, spouse, deductions, credits) decides the real number.
   Rules checked Dec 30, 2026 on irs.gov: self-employment tax is 15.3% of 92.35% of net earnings, only from $400 up;
   half of it is deducted before income tax. Texas has no state income tax. */
import { toCents, sum, type Cents } from "./money";
import type { ExpenseTaxRow } from "./types";

export const SE_MIN: Cents = 40000;
const SE_SHARE = 0.9235, SE_RATE = 0.153;
const NOT_DEDUCTED = ["refunds", "personal", "uncategorized"];

export interface FederalEstimate { income: Cents; expenses: Cents; startup: Cents; mileage: Cents; taxProfit: Cents; selfEmployment: Cents; incomeTax: Cents; total: Cents }

export function estimateFederal(i: { income: Cents; rows: ExpenseTaxRow[]; startupLimit: Cents; mileage: Cents; rate: number }): FederalEstimate {
  const of = (f: (r: ExpenseTaxRow) => boolean) => sum(i.rows.filter(f).map((r) => toCents(r.deductible_amount)));
  const startup = Math.min(of((r) => r.line_key === "startup"), i.startupLimit);
  const expenses = of((r) => r.line_key !== "startup" && !NOT_DEDUCTED.includes(r.line_key));
  const taxProfit = i.income - expenses - startup - i.mileage;
  const net = Math.round(taxProfit * SE_SHARE);
  const selfEmployment = net >= SE_MIN ? Math.round(net * SE_RATE) : 0;
  const incomeTax = taxProfit > 0 ? Math.round((taxProfit - Math.round(selfEmployment / 2)) * i.rate) : 0;
  return { income: i.income, expenses, startup, mileage: i.mileage, taxProfit, selfEmployment, incomeTax, total: selfEmployment + incomeTax };
}
