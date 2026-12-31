import { describe, it, expect } from "vitest";
import { estimateFederal } from "../lib/incomeTax";
import { salesTaxDue } from "../lib/salesTax";
import type { ExpenseTaxRow } from "../lib/types";

const row = (line_key: string, deductible_amount: number) => ({ line_key, deductible_amount }) as ExpenseTaxRow;
const base = { startupLimit: 500000, mileage: 0, rate: 0.12 };

describe("federal estimate", () => {
  it("is zero on a loss (2026 numbers)", () => {
    const e = estimateFederal({ ...base, income: 260250, mileage: 36906, rows: [row("cogs_purchases", 3320.77), row("startup", 1116.78), row("personal", 50), row("refunds", 10)] });
    expect(e).toMatchObject({ expenses: 332077, startup: 111678, taxProfit: -220411, selfEmployment: 0, incomeTax: 0, total: 0 });
  });
  it("adds self-employment tax and income tax on a profit", () => {
    const e = estimateFederal({ ...base, income: 1000000, rows: [] });
    expect(e.selfEmployment).toBe(141296); // 10,000 x 92.35% x 15.3%
    expect(e.incomeTax).toBe(Math.round((1000000 - 70648) * 0.12));
    expect(e.total).toBe(e.selfEmployment + e.incomeTax);
  });
  it("has no self-employment tax under $400 of net earnings, and caps startup costs", () => {
    expect(estimateFederal({ ...base, income: 43000, rows: [] }).selfEmployment).toBe(0);
    expect(estimateFederal({ ...base, income: 0, rows: [row("startup", 6000)] }).startup).toBe(500000);
  });
});

describe("Texas sales tax due date", () => {
  const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
  it("is the 20th after the period, moved off weekends", () => {
    expect(ymd(salesTaxDue(new Date(2026, 11, 31), "quarterly"))).toBe("2027-1-20");
    expect(ymd(salesTaxDue(new Date(2027, 1, 28), "monthly"))).toBe("2027-3-22"); // Mar 20, 2027 is a Saturday
    expect(ymd(salesTaxDue(new Date(2026, 5, 30), "annual"))).toBe("2027-1-20");
  });
});
