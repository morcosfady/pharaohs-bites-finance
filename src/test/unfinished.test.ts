import { describe, it, expect } from "vitest";
import { isUnfinishedCheckout, worthFollowUp } from "../lib/unfinished";
import type { Order } from "../lib/types";

const now = Date.parse("2026-12-25T18:00:00Z");
const o = (id: string, at: string, x: Partial<Order> = {}) => ({ id, created_at: at, source: "website", status: "pending_whatsapp_confirmation", payment_status: "unpaid", customer_phone: "(555) 000-7333", ...x }) as Order;
const paid = { status: "confirmed", payment_status: "paid" } as const;

describe("checkouts that were never paid", () => {
  it("are not orders; paid ones and the owner's own manual orders are", () => {
    expect(isUnfinishedCheckout(o("a", "2026-12-25T17:01:00Z"))).toBe(true);
    expect(isUnfinishedCheckout(o("b", "2026-12-25T17:03:00Z", paid))).toBe(false);
    expect(isUnfinishedCheckout(o("c", "2026-12-25T17:03:00Z", { source: "manual" }))).toBe(false);
    expect(isUnfinishedCheckout(o("d", "2026-12-25T17:03:00Z", { payment_status: "partially_paid" }))).toBe(false);
  });
  it("are only offered for follow-up when the customer did not come back and pay", () => {
    const first = o("a", "2026-12-25T17:01:00Z"), second = o("b", "2026-12-25T17:03:00Z", { ...paid, customer_phone: "+1 555 000 7333" });
    expect(worthFollowUp([second, first], now)).toEqual([]);
    expect(worthFollowUp([first], now)).toEqual([first]);
    expect(worthFollowUp([o("x", "2026-12-25T17:50:00Z")], now)).toEqual([]); // may still be typing the card
    expect(worthFollowUp([o("y", "2026-12-01T17:50:00Z")], now)).toEqual([]);
  });
});
