import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import {
  mockOnlinePaymentsSummary,
  mockOtpEvents,
  mockOtpUsage,
  mockPlatformOnlinePayments,
  mockPlatformOtpUsage,
} from "@/src/mocks/usage-report-mocks";

const ok = (data: unknown) => ({ data, isLoading: false, isError: false, refetch: () => {} });
vi.mock("@/src/store/api/platform-api", () => ({
  useGetPlatformOtpUsageQuery: () => ok(mockPlatformOtpUsage()),
  useGetPlatformOnlinePaymentsQuery: () => ok(mockPlatformOnlinePayments()),
  useGetPlatformTenantOtpUsageQuery: () => ok(mockOtpUsage()),
  useGetPlatformTenantOnlinePaymentsQuery: () => ok(mockOnlinePaymentsSummary()),
  useGetPlatformTenantOtpEventsQuery: () => ok(mockOtpEvents()),
}));

import { PlatformTenantActivity, PlatformUsageOverview } from "@/src/features/platform/platform-usage-sections";

beforeEach(() => cleanup());

describe("platform OTP and online payment sections", () => {
  it("lists jewellers with alerts, SMS account and estimated platform cost", () => {
    render(<PlatformUsageOverview />);
    expect(screen.getAllByText("Ponnu Jewellers").length).toBe(2);
    expect(screen.getByText(/212 OTP requests today/)).toBeTruthy();
    expect(screen.getByText(/webhooks failed login/)).toBeTruthy();
    expect(screen.getByText(/on the platform SMS account/)).toBeTruthy();
    expect(screen.getByText("Their own")).toBeTruthy();
    const link = screen.getAllByRole("link", { name: "Malabar Gold Retail" })[0] as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/platform/tenants/tnt_01/activity");
  });

  it("shows one jeweller's online payments and OTPs, without the jeweller-only links", () => {
    render(<PlatformTenantActivity tenantId="tnt_01" />);
    expect(screen.getByText("Online attempts")).toBeTruthy();
    expect(screen.getByText("OTP SMS sent")).toBeTruthy();
    expect(screen.getByText("Recent OTPs")).toBeTruthy();
    expect(screen.queryByText(/Review payments needing attention/)).toBeNull();
  });
});
