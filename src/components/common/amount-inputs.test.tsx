import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

afterEach(cleanup);
import { MoneyInput, PercentInput, WeightInput } from "./amount-inputs";
import { bpsToPercentText, gramsInputToMgExact, rupeesInputToPaiseExact } from "@/src/lib/exact-money";

function Harness({ kind }: { kind: "money" | "weight" | "percent" }) {
  const [v, setV] = useState("");
  const C = kind === "money" ? MoneyInput : kind === "weight" ? WeightInput : PercentInput;
  return <C aria-label="amount" value={v} onValueChange={setV} />;
}

describe("amount inputs", () => {
  it("money accepts 2 decimals and ignores a third", () => {
    render(<Harness kind="money" />);
    const box = screen.getByLabelText("amount") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "1250.5" } });
    expect(box.value).toBe("1250.5");
    fireEvent.change(box, { target: { value: "1250.555" } });
    expect(box.value).toBe("1250.5");
    fireEvent.change(box, { target: { value: "1e3" } });
    expect(box.value).toBe("1250.5");
  });
  it("weight accepts 3 decimals; percent caps at 100", () => {
    const { unmount } = render(<Harness kind="weight" />);
    const w = screen.getByLabelText("amount") as HTMLInputElement;
    fireEvent.change(w, { target: { value: "12.345" } });
    expect(w.value).toBe("12.345");
    unmount();
    render(<Harness kind="percent" />);
    const p = screen.getByLabelText("amount") as HTMLInputElement;
    fireEvent.change(p, { target: { value: "2.5" } });
    fireEvent.change(p, { target: { value: "101" } });
    expect(p.value).toBe("2.5");
  });
  it("exact conversions", () => {
    expect(gramsInputToMgExact("12.345")).toBe(12_345);
    expect(gramsInputToMgExact("0.5")).toBe(500);
    expect(gramsInputToMgExact("1.2345")).toBeNull();
    expect(rupeesInputToPaiseExact("2.5")).toBe(250);
    expect(bpsToPercentText(250)).toBe("2.5");
    expect(bpsToPercentText(1000)).toBe("10");
    expect(bpsToPercentText(305)).toBe("3.05");
  });
});
