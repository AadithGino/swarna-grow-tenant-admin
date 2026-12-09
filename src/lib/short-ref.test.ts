import { describe, expect, it } from "vitest";
import { shortRef, shortRefsInText } from "./short-ref";

describe("shortRef", () => {
  it("shortens internal ids", () => {
    expect(shortRef("dmso_45x3")).toBe("#45X3");
    expect(shortRef("dmbo_7166")).toBe("#7166");
  });
  it("leaves human references alone", () => {
    expect(shortRef("SO-1046")).toBe("SO-1046");
    expect(shortRef("CUS-10483")).toBe("CUS-10483");
    expect(shortRef(undefined)).toBe("");
  });
  it("shortens ids inside labels", () => {
    expect(shortRefsInText("Digital gold buy dmbo_7166")).toBe("Digital gold buy #7166");
    expect(shortRefsInText("Order SO-1046")).toBe("Order SO-1046");
  });
});
