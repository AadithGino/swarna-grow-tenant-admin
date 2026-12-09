// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { applyTenantTheme, brandInitials, buildTenantTheme, contrast, parseHex, THEME_VARS } from "@/src/lib/tenant-theme";

const WHITE = [255, 255, 255] as [number, number, number];
const hex = (value: string) => parseHex(value)!;

describe("tenant theme", () => {
  it("sets every brand variable", () => {
    const theme = buildTenantTheme("#1f4e79", "#e0a526");
    for (const name of THEME_VARS) expect(theme[name]).toMatch(/^#[0-9a-f]{6}$/);
    expect(theme["--wine"]).toBe("#1f4e79");
    expect(theme["--gold-bright"]).toBe("#e0a526");
  });

  it("keeps text readable even for pale brand colours", () => {
    const theme = buildTenantTheme("#ffd400", "#fff3a0");
    expect(contrast(hex(theme["--wine"]), WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(theme["--gold"]), WHITE)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(theme["--side-gold"]), hex(theme["--side-1"]))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hex(theme["--side-active-ink"]), hex(theme["--side-active"]))).toBeGreaterThanOrEqual(7);
    expect(contrast(WHITE, hex(theme["--side-2"]))).toBeGreaterThanOrEqual(7);
  });

  it("falls back to Swarna Grow colours for bad input", () => {
    expect(buildTenantTheme("red", null)["--wine"]).toBe("#730321");
    expect(buildTenantTheme(undefined, "nope")["--gold-bright"]).toBe("#c9a227");
  });

  it("applies to the page and removes cleanly", () => {
    const root = document.createElement("div");
    const undo = applyTenantTheme(buildTenantTheme("#1f4e79", "#e0a526"), root);
    expect(root.style.getPropertyValue("--wine")).toBe("#1f4e79");
    expect(root.dataset.tenantTheme).toBe("on");
    undo();
    expect(root.style.getPropertyValue("--wine")).toBe("");
    expect(root.dataset.tenantTheme).toBeUndefined();
  });

  it("makes initials for shops without a logo", () => {
    expect(brandInitials("Ponnu Jewellers")).toBe("PJ");
    expect(brandInitials("malabar")).toBe("MA");
    expect(brandInitials("")).toBe("?");
  });
});
