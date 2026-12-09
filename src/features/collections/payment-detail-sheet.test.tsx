import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/src/components/common/permission-gate", () => ({ PermissionGate: () => null }));
vi.mock("@/src/features/audit/entity-audit-tab", () => ({ EntityAuditTab: () => null }));

const detail = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
vi.mock("@/src/store/api/admin-api", () => ({
  useGetPaymentQuery: () => ({ data: detail.current, isLoading: false, isError: false, refetch: () => {} }),
}));

import { PaymentDetailSheet } from "@/src/features/collections/payment-detail-sheet";

const base = {
  id: "pay_1",
  receiptNumber: "RCP-1",
  paidAt: "2026-12-08T05:00:00.000Z",
  mode: "ONLINE_GATEWAY",
  status: "FAILED",
  source: "CUSTOMER_APP",
  amountPaise: 500_000,
  netAmount: { amountPaise: 500_000 },
  grossAmount: { amountPaise: 500_000 },
  refundedAmount: { amountPaise: 0 },
  customer: { id: "cus_1", name: "Anjali Nair" },
  scheme: { id: "sch_1", enrollmentNumber: "ENR-1" },
};

beforeEach(() => cleanup());

describe("payment detail drawer", () => {
  it("shows the PhonePe account, ids and why it failed", () => {
    detail.current = {
      ...base,
      gateway: {
        provider: "PHONEPE",
        accountKey: "branch:b2:a1",
        accountLabel: "Kothamangalam account",
        merchantOrderId: "SG-ORD-222",
        transactionId: "T2512081234",
        instrument: "UPI INTENT",
        failureReason: { code: "PAYMENT_DECLINED", label: "Declined by the customer's bank" },
      },
    };
    render(<PaymentDetailSheet paymentId="pay_1" onOpenChange={() => {}} />);
    expect(screen.getByText("Kothamangalam account")).toBeTruthy();
    expect(screen.getByText("T2512081234")).toBeTruthy();
    expect(screen.getByText("SG-ORD-222")).toBeTruthy();
    expect(screen.getByText("Declined by the customer's bank")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy Transaction ID" })).toBeTruthy();
  });

  it("has no PhonePe section for a cash payment", () => {
    detail.current = { ...base, mode: "CASH", status: "SUCCESS", gateway: null };
    render(<PaymentDetailSheet paymentId="pay_1" onOpenChange={() => {}} />);
    expect(screen.getByText("Anjali Nair")).toBeTruthy();
    expect(screen.queryByText("PhonePe")).toBeNull();
  });
});
