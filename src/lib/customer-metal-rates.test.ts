import { describe, expect, it } from "vitest";
import { customerMetalRateCells, type CustomerMetalRate } from "./customer-metal-rates";

const row = (metal: "GOLD" | "SILVER", buy: number | null, sell: number | null): CustomerMetalRate => ({
  metal, finenessPpm: 999_000, buyRatePerGramPaise: buy, sellRatePerGramPaise: sell, effectiveAt: null,
  status: buy == null ? "STALE_RATE" : "OK",
});

describe("customerMetalRateCells", () => {
  it("shows buy and sell for both metals, gold first, with no wallet involved", () => {
    const cells = customerMetalRateCells([row("SILVER", 17_000, 16_700), row("GOLD", 1_316_000, 1_290_000)]);
    expect(cells.map((c) => [c.label, c.buy, c.sell])).toEqual([
      ["24K gold", "₹13,160.00", "₹12,900.00"],
      ["Silver", "₹170.00", "₹167.00"],
    ]);
  });
  it("shows a dash for a stale price and nothing when the module is off", () => {
    expect(customerMetalRateCells([row("GOLD", null, null)])[0]).toMatchObject({ buy: "—", sell: "—" });
    expect(customerMetalRateCells([])).toEqual([]);
    expect(customerMetalRateCells(undefined)).toEqual([]);
  });
});
