import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { mockOnlinePaymentsSummary } from "@/src/mocks/usage-report-mocks";

const summary = vi.hoisted(() => ({ current: null as unknown }));
const accounts = vi.hoisted(() => ({ data: [] as Array<{ gatewayAccountKey: string; label: string }> }));
const lastArgs = vi.hoisted(() => ({ value: null as unknown }));

vi.mock("@/src/store/api/admin-api", () => ({
  useGetGatewayAccountsQuery: () => accounts,
  useGetOnlinePaymentsSummaryQuery: (args: unknown) => {
    lastArgs.value = args;
    return { data: summary.current, isLoading: false, isError: false, refetch: () => {} };
  },
}));

import { OnlinePaymentsPanel, OnlineSummaryBody } from "@/src/features/collections/online-payments-panel";

beforeEach(() => {
  cleanup();
  summary.current = mockOnlinePaymentsSummary();
  accounts.data = [];
});

describe("online payments panel", () => {
  it("shows attempts, success rate, money, sources, reasons and accounts", () => {
    render(<OnlinePaymentsPanel from="2026-11-09" to="2026-12-08" />);
    const s = summary.current as ReturnType<typeof mockOnlinePaymentsSummary>;
    expect(screen.getByText(String(s.totals.attempts))).toBeTruthy();
    expect(screen.getByText(`${s.totals.successRate}%`)).toBeTruthy();
    expect(screen.getByText("Payment links")).toBeTruthy();
    expect(screen.getByText("Customer cancelled the payment")).toBeTruthy();
    expect(screen.getByText("Kothamangalam account")).toBeTruthy();
    expect(screen.getByText(/Review payments needing attention/)).toBeTruthy();
    expect(lastArgs.value).toEqual({ from: "2026-11-09", to: "2026-12-08" });
  });

  it("lets the jeweller pick a PhonePe account only when there are branch accounts", () => {
    render(<OnlinePaymentsPanel from="2026-11-09" to="2026-12-08" />);
    expect(screen.queryByLabelText("PhonePe account")).toBeNull();
    cleanup();
    accounts.data = [
      { gatewayAccountKey: "MAIN", label: "Main account" },
      { gatewayAccountKey: "branch:b2:a1", label: "Kothamangalam account" },
    ];
    render(<OnlinePaymentsPanel from="2026-11-09" to="2026-12-08" />);
    expect(screen.getByLabelText("PhonePe account")).toBeTruthy();
  });

  it("shows alerts, and an empty state when there were no online payments", () => {
    const empty = {
      ...mockOnlinePaymentsSummary(),
      totals: { attempts: 0, success: 0, failed: 0, pending: 0, collectedPaise: 0, successRate: null },
      alerts: [{ code: "WEBHOOK_LOGIN_FAILING", message: "7 PhonePe webhooks failed login in the last 24 hours." }],
      stuckPending: { count: 0, olderThanMinutes: 30 },
    };
    render(<OnlineSummaryBody summary={empty} />);
    expect(screen.getByText(/7 PhonePe webhooks failed login/)).toBeTruthy();
    expect(screen.getByText("No online payments in this period")).toBeTruthy();
    expect(screen.queryByText(/Review payments needing attention/)).toBeNull();
  });
});
