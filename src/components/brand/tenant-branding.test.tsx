import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const theme = vi.hoisted(() => ({ data: { enabled: false } as Record<string, unknown> }));
vi.mock("@/src/store/api/admin-api", () => ({ useGetBrandingThemeQuery: () => ({ data: theme.data }) }));

import { TenantBrandingProvider, TenantBrandMark, useAdminProductName } from "@/src/components/brand/tenant-branding";

function Name() {
  return <span data-testid="name">{useAdminProductName()}</span>;
}

beforeEach(() => {
  cleanup();
  document.documentElement.removeAttribute("style");
  document.title = "SwarnaGrow — Gold Savings";
});

describe("custom branding in the admin shell", () => {
  it("keeps Swarna Grow when the platform hasn't turned it on", () => {
    theme.data = { enabled: false };
    render(<TenantBrandingProvider><TenantBrandMark /><Name /></TenantBrandingProvider>);
    expect(screen.getByText("SWARNA GROW")).toBeTruthy();
    expect(screen.getByTestId("name").textContent).toBe("Swarna Grow");
    expect(document.documentElement.style.getPropertyValue("--wine")).toBe("");
  });

  it("shows the shop's name and colours, then restores everything when it leaves", () => {
    theme.data = { enabled: true, displayName: "Ponnu Jewellers", logoUrl: null, primaryColor: "#1f4e79", accentColor: "#e0a526", revision: 3 };
    const view = render(<TenantBrandingProvider><TenantBrandMark /><Name /></TenantBrandingProvider>);
    expect(screen.getByTitle("Ponnu Jewellers")).toBeTruthy();
    expect(screen.queryByText("SWARNA GROW")).toBeNull();
    expect(screen.getByText("PJ")).toBeTruthy();
    expect(screen.getByTestId("name").textContent).toBe("Ponnu Jewellers");
    expect(document.documentElement.style.getPropertyValue("--wine")).toBe("#1f4e79");
    expect(document.title).toBe("Ponnu Jewellers · Admin");
    view.unmount();
    expect(document.documentElement.style.getPropertyValue("--wine")).toBe("");
    expect(document.title).toBe("SwarnaGrow — Gold Savings");
  });

  it("shows the logo when the shop has one", () => {
    theme.data = { enabled: true, displayName: "Ponnu Jewellers", logoUrl: "https://cdn.example.com/logo.png", primaryColor: "#1f4e79", accentColor: "#e0a526", revision: 3 };
    render(<TenantBrandingProvider><TenantBrandMark /></TenantBrandingProvider>);
    expect((screen.getByAltText("Ponnu Jewellers") as HTMLImageElement).src).toBe("https://cdn.example.com/logo.png");
  });
});
