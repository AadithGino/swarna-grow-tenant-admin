import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { mockOtpEvents, mockOtpUsage } from "@/src/mocks/usage-report-mocks";
import { OtpUsagePanel } from "@/src/features/settings/otp-usage-panel";

const usage = mockOtpUsage();
const eventCalls: Array<Record<string, unknown>> = [];
const useUsage = () => ({ data: usage, isLoading: false, isError: false, refetch: () => {} });
const useEvents = (args: { mobile?: string; cursor?: string }) => {
  eventCalls.push(args);
  return { data: mockOtpEvents(args.mobile), isLoading: false };
};

beforeEach(() => {
  cleanup();
  eventCalls.length = 0;
});

describe("OTP usage panel", () => {
  it("shows sent, verified rate, purposes, whose SMS account, and recent OTPs", () => {
    render(<OtpUsagePanel useUsage={useUsage} useEvents={useEvents} />);
    expect(screen.getByText(String(usage.totals.sent))).toBeTruthy();
    expect(screen.getByText(`${usage.totals.verifiedRate}%`)).toBeTruthy();
    expect(screen.getAllByText("Customer login").length).toBeGreaterThan(0);
    expect(screen.getByText("Sent from your own SMS account")).toBeTruthy();
    expect(screen.getAllByText("Entered correctly").length).toBeGreaterThan(1);
    expect(screen.getByText("Too many wrong tries")).toBeTruthy();
  });

  it("searches by a full mobile number only", () => {
    render(<OtpUsagePanel useUsage={useUsage} useEvents={useEvents} />);
    const input = screen.getByLabelText("Search by mobile number");
    const button = screen.getByRole("button", { name: /Search/ });
    fireEvent.change(input, { target: { value: "98888" } });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input, { target: { value: "98888 77766" } });
    fireEvent.click(button);
    expect(eventCalls.at(-1)).toEqual({ mobile: "9888877766" });
  });
});
