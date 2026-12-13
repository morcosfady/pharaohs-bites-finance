import { describe, it, expect } from "vitest";
import { splitProfit, PEOPLE } from "./salary";

describe("salary split", () => {
  it("is 60/40", () => { expect(PEOPLE.map((p) => p.share)).toEqual([0.6, 0.4]); });
  it("splits a profit", () => { expect(splitProfit(100000)).toEqual({ fady: 60000, howaida: 40000 }); });
  it("splits a loss the same way", () => { expect(splitProfit(-222761)).toEqual({ fady: -133657, howaida: -89104 }); });
  it("zero", () => { const s = splitProfit(0); expect(s.fady + s.howaida).toBe(0); });
  it("odd cents always add up", () => {
    for (const p of [1, 7, 333, 12345, -99]) { const s = splitProfit(p); expect(s.fady + s.howaida).toBe(p); }
  });
});
