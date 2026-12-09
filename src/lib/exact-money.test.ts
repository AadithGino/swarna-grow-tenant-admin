import { describe, expect, it } from "vitest";
import { bpsFeePaise, collectionGoldMg, mulDivExact, rupeesInputToPaiseExact } from "./exact-money";

describe("rupeesInputToPaiseExact", () => {
  it("accepts plain amounts up to 2 decimals", () => {
    expect(rupeesInputToPaiseExact("1234.5")).toBe(123450);
    expect(rupeesInputToPaiseExact("1,23,456.78")).toBe(12345678);
    expect(rupeesInputToPaiseExact(".5")).toBe(50);
    expect(rupeesInputToPaiseExact("7.")).toBe(700);
    expect(rupeesInputToPaiseExact("0")).toBe(0);
    expect(rupeesInputToPaiseExact(0.29)).toBe(29);
    expect(rupeesInputToPaiseExact(1234567.89)).toBe(123456789);
  });
  it("rejects anything that would be guessed at", () => {
    for (const bad of ["10.005", "1.005", "1e3", "0x10", "-5", "", ".", "abc", "1.2.3", "Infinity"]) {
      expect(rupeesInputToPaiseExact(bad)).toBeNull();
    }
    expect(rupeesInputToPaiseExact(10.005)).toBeNull();
    expect(rupeesInputToPaiseExact(-1)).toBeNull();
    expect(rupeesInputToPaiseExact(Number.NaN)).toBeNull();
    expect(rupeesInputToPaiseExact(null)).toBeNull();
  });
});

describe("exact previews match the server", () => {
  it("fee rounds half-up, not down", () => {
    // ₹1,234.55 × 2.5% = ₹30.86375 → server keeps ₹30.86; ₹999.90 × 2.5% = 2499.75 paise → 2500
    expect(bpsFeePaise(123455, 250)).toBe(3086);
    expect(bpsFeePaise(99990, 250)).toBe(2500);
    expect(bpsFeePaise(0, 250)).toBe(0);
  });
  it("gold estimate follows the plan's rounding and precision", () => {
    // ₹5,000 at ₹7,123.45/g = 701.9071… mg
    expect(collectionGoldMg(500000, 712345, "HALF_UP")).toBe(702);
    expect(collectionGoldMg(500000, 712345, "ROUND_DOWN")).toBe(701);
    expect(collectionGoldMg(500000, 712345, "ROUND_UP")).toBe(702);
    expect(collectionGoldMg(500000, 712345, "HALF_UP", 10)).toBe(700);
    expect(collectionGoldMg(500000, 712345, "ROUND_UP", 10)).toBe(710);
    expect(collectionGoldMg(500000, 0)).toBe(0);
  });
  it("stays exact past 2^53", () => {
    expect(mulDivExact(9_000_000_000_000, 9_999, 10_000, "ROUND_DOWN")).toBe(8_999_100_000_000);
  });
});

import { validatePayableAmount } from "./payment-form-validation";
import { validateHandoverAcceptedAmount, validateHandoverAmount } from "./cash-handover-form-validation";
import { rupeeInputToPaise } from "./digital-metals-display";

describe("money entry screens reject amounts with more than 2 decimals", () => {
  const quote = { min: 100, max: 50_000, eligible: true };
  it("payments and cash handovers", () => {
    expect(validatePayableAmount(1000.5, quote)).toBeUndefined();
    expect(validatePayableAmount(1000.005, quote)).toMatch(/2 decimal/);
    expect(validateHandoverAmount(250.25)).toBeUndefined();
    expect(validateHandoverAmount(250.255)).toMatch(/2 decimal/);
    expect(validateHandoverAcceptedAmount(99.999)).toMatch(/2 decimal/);
  });
  it("digital gold amounts", () => {
    expect(rupeeInputToPaise("6000.50")).toBe(600050);
    expect(rupeeInputToPaise("6000.505")).toBeNull();
  });
});
