import { describe, it, expect } from "vitest";
import { buildBuckets, monthsOfYear, byWeekday } from "./salesTrend";
import type { OrderFinancial, Refund } from "./types";

const o = (created: string, sales: number, extra: Partial<OrderFinancial> = {}) => ({
  id: created, created_at: created, status: "confirmed", deleted_at: null, gross_product_revenue: sales, discount: 0, total: sales,
  delivery_method: "delivery", customer_id: "c1", customer_phone: "", customer_name: "A", ...extra,
}) as unknown as OrderFinancial;

describe("salesTrend", () => {
  const now = new Date(2026, 11, 12, 12); // Sat Dec 12 2026
  it("zero-fills weeks and marks the current one partial", () => {
    const b = buildBuckets([o(new Date(2026, 11, 7, 9).toISOString(), 30)], [], "week", now, 4);
    expect(b.map((x) => x.sales)).toEqual([0, 0, 0, 3000]);
    expect(b[3].partial).toBe(true);
    expect(b[3].label).toBe("Dec 7");
  });
  it("puts Sunday in the week that started Monday", () => {
    const b = buildBuckets([o(new Date(2026, 11, 6, 22).toISOString(), 10)], [], "week", now, 2);
    expect(b[0].sales).toBe(1000);
  });
  it("skips cancelled and deleted orders, subtracts the full refund", () => {
    const orders = [o(new Date(2026, 10, 3).toISOString(), 50), o(new Date(2026, 10, 4).toISOString(), 99, { status: "cancelled" } as Partial<OrderFinancial>), o(new Date(2026, 10, 5).toISOString(), 99, { deleted_at: "x" } as Partial<OrderFinancial>)];
    const refunds = [{ refunded_at: new Date(2026, 10, 9).toISOString(), amount: 10.83, tax_portion: 0.83, voided_at: null } as unknown as Refund];
    const b = buildBuckets(orders, refunds, "month", now, 2);
    expect(b[0].sales).toBe(5000 - 1083);
    expect(b[0].orders).toBe(1);
  });
  it("counts new vs returning customers", () => {
    const orders = [o(new Date(2026, 9, 3).toISOString(), 10), o(new Date(2026, 10, 3).toISOString(), 10), o(new Date(2026, 10, 4).toISOString(), 10, { customer_id: "c2" } as Partial<OrderFinancial>)];
    const b = buildBuckets(orders, [], "month", now, 3);
    expect([b[0].newCustomers, b[1].newCustomers, b[1].returning]).toEqual([1, 1, 1]);
  });
  it("counts the whole order total (delivery, tax, tip), not just dishes", () => {
    const b = buildBuckets([o(new Date(2026, 11, 8, 10).toISOString(), 158, { total: 233.14 } as Partial<OrderFinancial>)], [], "week", now, 1);
    expect(b[0].sales).toBe(23314);
  });
  it("months of year and weekdays", () => {
    const orders = [o(new Date(2026, 1, 2, 10).toISOString(), 20)];
    expect(monthsOfYear(orders, [], 2026)[1]).toBe(2000);
    expect(byWeekday(orders)[0]).toEqual({ day: "Mon", sales: 2000, orders: 1 });
  });
});
