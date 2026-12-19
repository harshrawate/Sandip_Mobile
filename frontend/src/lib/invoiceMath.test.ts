import { describe, expect, it } from "vitest";
import { computeTotals, fromPaise, toPaise } from "./invoiceMath";

describe("invoiceMath", () => {
  it("2 x 500.00 @18 -> 1180.00", () => {
    const t = computeTotals([{ quantity: 2, unitPaise: 50000n, rateHundredths: 1800n }], 0n);
    expect([fromPaise(t.subtotal), fromPaise(t.tax), fromPaise(t.total)]).toEqual(["1000.00", "180.00", "1180.00"]);
  });
  it("1 x 0.05 @50% -> tax 0.03 (half up) and per-line sum", () => {
    const l = { quantity: 1, unitPaise: 5n, rateHundredths: 5000n };
    expect(fromPaise(computeTotals([l], 0n).tax)).toBe("0.03");
    expect(fromPaise(computeTotals([l, l, l], 0n).tax)).toBe("0.09");
  });
  it("parses and formats exactly", () => {
    expect(toPaise("10.5")).toBe(1050n);
    expect(toPaise("10.005")).toBeNull();
    expect(toPaise("abc")).toBeNull();
    expect(fromPaise(5n)).toBe("0.05");
  });
});
