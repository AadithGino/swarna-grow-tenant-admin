import { describe, expect, it } from "vitest";
import {
  formatLeaseDate,
  formatLeaseGrams,
  formatLeasePeriod,
  gramsInputToUg,
  leaseLineKindLabel,
  leaseLineState,
  ugToGramsInput,
} from "./gold-lease";

describe("gold lease helpers", () => {
  it("parses grams into micrograms without float error", () => {
    expect(gramsInputToUg("10")).toBe(10_000_000);
    expect(gramsInputToUg("10.5")).toBe(10_500_000);
    expect(gramsInputToUg("0.1")).toBe(100_000);
    expect(gramsInputToUg("2.345")).toBe(2_345_000);
    expect(gramsInputToUg("10.")).toBe(10_000_000);
  });

  it("rejects bad grams input", () => {
    expect(gramsInputToUg("")).toBeNull();
    expect(gramsInputToUg("0")).toBeNull();
    expect(gramsInputToUg("1.2345")).toBeNull();
    expect(gramsInputToUg("-1")).toBeNull();
    expect(gramsInputToUg("1e3")).toBeNull();
    expect(gramsInputToUg("abc")).toBeNull();
  });

  it("formats grams by truncating, never rounding up", () => {
    expect(formatLeaseGrams("10000000")).toBe("10.000 g");
    expect(formatLeaseGrams("233134")).toBe("0.233 g");
    expect(formatLeaseGrams(2_999_999)).toBe("2.999 g");
    expect(ugToGramsInput("2450000")).toBe("2.45");
    expect(ugToGramsInput(10_000_000)).toBe("10");
  });

  it("formats IST calendar dates without time-zone drift", () => {
    expect(formatLeaseDate("2027-02-01")).toBe("1 Feb 2027");
    expect(formatLeasePeriod({ periodStart: "2026-12-15", periodEnd: "2027-02-01" })).toBe("15 Dec – 31 Jan");
    expect(formatLeasePeriod({ periodStart: "2027-11-01", periodEnd: "2027-11-15" })).toBe("1 Nov – 14 Nov");
  });

  it("labels lines and their state", () => {
    expect(leaseLineKindLabel({ kind: "STUB_PLUS_MONTH", stubDays: 17 })).toBe("First bonus (month + 17 days)");
    expect(leaseLineKindLabel({ kind: "EARLY_CLOSE", stubDays: 1 })).toBe("Early-close bonus (1 day)");
    expect(leaseLineState({ status: "SCHEDULED", dueDate: "2027-02-01" }, "2027-02-01")).toBe("due");
    expect(leaseLineState({ status: "SCHEDULED", dueDate: "2027-03-01" }, "2027-02-01")).toBe("upcoming");
    expect(leaseLineState({ status: "CREDITED", dueDate: "2027-02-01" }, "2027-05-01")).toBe("credited");
    expect(leaseLineState({ status: "CANCELLED", dueDate: "2027-02-01" }, "2027-05-01")).toBe("cancelled");
  });
});
