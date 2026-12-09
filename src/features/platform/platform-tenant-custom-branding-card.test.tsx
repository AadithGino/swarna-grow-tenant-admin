import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const save = vi.hoisted(() => vi.fn());
vi.mock("@/src/store/api/platform-api", () => ({
  useSetPlatformTenantCustomBrandingMutation: () => [save, { isLoading: false }],
}));

import { PlatformTenantCustomBrandingCard } from "@/src/features/platform/platform-tenant-custom-branding-card";
import type { PlatformTenantDetail } from "@/src/types/platform";

function tenant(summary: Record<string, unknown>) {
  return {
    id: "tnt_1",
    businessName: "Ponnu Jewellers Pvt Ltd",
    branding: { logoUrl: null, primaryColor: "#1f4e79", accentColor: "#e0a526", displayName: "Ponnu Jewellers" },
    customBranding: { enabled: false, updatedAt: null, hasLogo: false, hasColours: true, displayName: "Ponnu Jewellers", primaryColor: "#1f4e79", accentColor: "#e0a526", logoUrl: null, ...summary },
  } as unknown as PlatformTenantDetail;
}

beforeEach(() => {
  cleanup();
  save.mockReset();
  save.mockReturnValue({ unwrap: () => Promise.resolve({}) });
});

describe("platform custom branding card", () => {
  it("previews the shop's branding and warns when there's no logo", () => {
    render(<PlatformTenantCustomBrandingCard tenant={tenant({})} />);
    expect(screen.getByText("Ponnu Jewellers")).toBeTruthy();
    expect(screen.getByText("PJ")).toBeTruthy();
    expect(screen.getByText(/No logo uploaded yet/)).toBeTruthy();
    expect(screen.getByText("Off")).toBeTruthy();
  });

  it("turns it on for this jeweller", async () => {
    render(<PlatformTenantCustomBrandingCard tenant={tenant({ hasLogo: true })} />);
    expect(screen.queryByText(/No logo uploaded yet/)).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Custom branding" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ tenantId: "tnt_1", enabled: true }));
  });
});
