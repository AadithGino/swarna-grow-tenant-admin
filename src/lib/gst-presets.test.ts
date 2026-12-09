import { describe, expect, it } from "vitest";
import {
  detectTaxSetup,
  formatPaise,
  gstinProblem,
  invoicePreview,
  mergeStandardTaxSettings,
  ownerSignOff,
  stateFromGstin,
  STANDARD_INTER_LINES,
  STANDARD_INTRA_LINES,
} from "./gst-presets";

describe("GSTIN helpers", () => {
  it("reads the state from the first two digits", () => {
    expect(stateFromGstin("32ABCDE1234F1Z5")).toBe("Kerala");
    expect(stateFromGstin("33abcde1234f1z5")).toBe("Tamil Nadu");
    expect(stateFromGstin("")).toBeNull();
  });
  it("explains problems in plain words", () => {
    expect(gstinProblem("")).toBeNull();
    expect(gstinProblem("32ABCDE1234F1Z5")).toBeNull();
    expect(gstinProblem("32ABC")).toMatch(/15 characters/);
    expect(gstinProblem("99ABCDE1234F1Z5")).toMatch(/state code/);
  });
});

describe("invoice preview", () => {
  const gold = BigInt(5_000_000); // ₹50,000
  const making = BigInt(500_000); // ₹5,000
  it("splits CGST and SGST in the same state", () => {
    const p = invoicePreview({ goldPaise: gold, makingPaise: making, sameState: true });
    expect(p.lines.map((l) => [l.label, formatPaise(l.paise)])).toEqual([
      ["CGST 1.5%", "₹825"],
      ["SGST 1.5%", "₹825"],
    ]);
    expect(formatPaise(p.total)).toBe("₹56,650");
  });
  it("charges IGST for another state", () => {
    const p = invoicePreview({ goldPaise: gold, makingPaise: making, sameState: false });
    expect(p.lines.map((l) => formatPaise(l.paise))).toEqual(["₹1,650"]);
  });
  it("rounds to the paisa exactly", () => {
    const p = invoicePreview({ goldPaise: BigInt(333), makingPaise: BigInt(0), sameState: false });
    expect(p.lines[0].paise).toBe(BigInt(10)); // 3% of ₹3.33 = 9.99 paise → 10
  });
});

describe("preset", () => {
  it("keeps codes already used by products", () => {
    const merged = mergeStandardTaxSettings(
      [{ code: "GST_3", rateBps: 300, active: true }],
      [{ classification: "GST_3", hsnSacCode: "7113", hsnSacType: "HSN" }],
    );
    expect(merged.rates.map((r) => r.code)).toEqual(["JEWELLERY", "GOLD_COIN_BAR", "SILVER_COIN_BAR", "GST_3"]);
    expect(merged.hsnSacMappings.find((m) => m.classification === "GOLD_COIN_BAR")?.hsnSacCode).toBe("7108");
    expect(merged.defaultClassification).toBe("JEWELLERY");
  });

  it("recognises the standard setup from saved values", () => {
    const merged = mergeStandardTaxSettings([], []);
    const cfg = {
      presentation: "ACCOUNTANT_COMPONENT_APPROVED",
      componentRules: [
        { supplyCase: "INTRA_STATE", componentLines: STANDARD_INTRA_LINES },
        { supplyCase: "INTER_STATE", componentLines: STANDARD_INTER_LINES },
      ],
    };
    expect(detectTaxSetup({ ...merged, checkoutTaxConfig: cfg })).toBe("STANDARD");
    expect(detectTaxSetup({})).toBe("NOT_SET");
    expect(
      detectTaxSetup({ ...merged, checkoutTaxConfig: { ...cfg, componentRules: [{ supplyCase: "INTRA_STATE", componentLines: [{ componentKey: "GST", rateBps: 300 }] }] } }),
    ).toBe("CUSTOM");
  });

  it("fills sign-off with the owner's confirmation", () => {
    const s = ownerSignOff("Arun Raj", new Date("2026-12-06T09:00:00Z"));
    expect(s.accountantSignOffReference).toBe("Confirmed by Arun Raj in Swarna Grow");
    expect(s.accountantApprovedAt).toBe("2026-12-06T09:00:00.000Z");
  });
});
