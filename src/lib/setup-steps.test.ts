import { describe, expect, it } from "vitest";
import { digitalGoldSetupSteps, storeSetupSteps } from "./setup-steps";

const base = {
  blockers: [],
  checkoutTaxConfig: null,
  checkoutTaxReady: false,
  pickupEnabled: false,
  deliveryEnabled: false,
  policiesApproved: 0,
  storeRateSet: false,
  publishedProducts: 0,
};

describe("storeSetupSteps", () => {
  it("starts with nothing done", () => {
    expect(storeSetupSteps(base).filter((s) => s.done)).toHaveLength(0);
  });
  it("marks steps done from saved data", () => {
    const steps = storeSetupSteps({
      ...base,
      checkoutTaxConfig: { sellerLegalName: "Kairali", sellerGstin: "32ABCDE1234F1Z5", presentation: "ACCOUNTANT_COMPONENT_APPROVED" },
      pickupEnabled: true,
      policiesApproved: 4,
      storeRateSet: true,
      publishedProducts: 3,
    });
    expect(steps.every((s) => s.done)).toBe(true);
  });
  it("a blocker keeps its step open", () => {
    const steps = storeSetupSteps({
      ...base,
      blockers: [{ code: "MISSING_HSN_SAC_MAPPING" }],
      checkoutTaxConfig: { presentation: "ACCOUNTANT_COMPONENT_APPROVED" },
    });
    expect(steps.find((s) => s.key === "tax")?.done).toBe(false);
  });
});

describe("digitalGoldSetupSteps", () => {
  it("waits on Swarna Grow for approval", () => {
    const steps = digitalGoldSetupSteps({
      tenantEnabled: true,
      assets: [{ rateTiming: "FRESH", issues: [] }],
      taxProfileApproved: false,
      termsVersion: null,
    });
    expect(steps.map((s) => s.done)).toEqual([true, true, true, false]);
    expect(steps[3].external).toBe(true);
  });
  it("missing settings and stale rates keep those steps open", () => {
    const steps = digitalGoldSetupSteps({
      tenantEnabled: false,
      assets: [{ rateTiming: "STALE", issues: [{ code: "SETTINGS_MISSING" }] }],
      taxProfileApproved: true,
      termsVersion: 3,
    });
    expect(steps.map((s) => s.done)).toEqual([false, false, false, true]);
  });
});
