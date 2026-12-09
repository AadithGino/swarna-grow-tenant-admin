import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { BranchPaymentAccount, PlatformTenantDetail } from "@/src/types/platform";

const calls: { save: unknown[]; active: unknown[] } = { save: [], active: [] };

vi.mock("@/src/config/env", () => ({ apiOrigin: () => "https://api.example.com" }));
vi.mock("@/src/lib/form-api-error", () => ({ handleFormApiError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/src/store/api/platform-api", () => ({
  useSaveBranchPaymentAccountMutation: () => [
    (arg: unknown) => ({ unwrap: async () => { calls.save.push(arg); return { status: "READY", verification: { verified: true } }; } }),
    { isLoading: false },
  ],
  useVerifyBranchPaymentAccountMutation: () => [() => ({ unwrap: async () => ({}) }), { isLoading: false }],
  useSetBranchPaymentAccountActiveMutation: () => [
    (arg: unknown) => ({ unwrap: async () => { calls.active.push(arg); return {}; } }),
    { isLoading: false },
  ],
}));

import { PlatformBranchPaymentAccountsCard } from "@/src/features/platform/platform-branch-payment-accounts-card";

function account(overrides: Partial<BranchPaymentAccount>): BranchPaymentAccount {
  return {
    branchId: "brn_1",
    branchName: "MG Road",
    branchCode: "MGR",
    branchActive: true,
    status: "USES_MAIN",
    takesNewPayments: false,
    accountId: null,
    clientIdMasked: null,
    clientVersion: null,
    environment: null,
    webhookConfigured: false,
    verificationStatus: null,
    lastVerifiedAt: null,
    activatedAt: null,
    pausedAt: null,
    updatedAt: null,
    previousAccounts: 0,
    ...overrides,
  };
}

function tenantWith(accounts: BranchPaymentAccount[]) {
  return { id: "tnt_1", integrations: { paymentGateway: {}, branchPaymentAccounts: accounts } } as unknown as PlatformTenantDetail;
}

beforeEach(() => {
  cleanup();
  calls.save = [];
  calls.active = [];
});

describe("branch payment accounts card", () => {
  it("shows each branch's state with the right action", () => {
    render(
      <PlatformBranchPaymentAccountsCard
        tenant={tenantWith([
          account({}),
          account({ branchId: "brn_2", branchName: "Thrissur", status: "READY", clientIdMasked: "••••1234", environment: "PRODUCTION" }),
          account({ branchId: "brn_3", branchName: "Kakkanad", status: "ACTIVE", takesNewPayments: true, clientIdMasked: "••••9999" }),
        ])}
      />,
    );
    expect(screen.getByText("Uses main account")).toBeTruthy();
    expect(screen.getByText("Verified, switched off")).toBeTruthy();
    expect(screen.getByText("Own account, on")).toBeTruthy();
    expect(screen.getByText("1 of 3 on own account")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Add account/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Switch on/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Pause/ })).toBeTruthy();
  });

  it("switches a verified branch account on", async () => {
    render(<PlatformBranchPaymentAccountsCard tenant={tenantWith([account({ status: "READY", clientIdMasked: "••••1234" })])} />);
    fireEvent.click(screen.getByRole("button", { name: /Switch on/ }));
    await waitFor(() => expect(calls.active).toEqual([{ tenantId: "tnt_1", branchId: "brn_1", active: true }]));
  });

  it("saves new credentials without the provider field the branch endpoint rejects", async () => {
    render(<PlatformBranchPaymentAccountsCard tenant={tenantWith([account({})])} />);
    fireEvent.click(screen.getByRole("button", { name: /Add account/ }));
    const inputs = screen.getAllByRole("textbox");
    // Order: client id, client version, webhook username (password fields are not textboxes).
    fireEvent.change(inputs[0], { target: { value: "M22BRANCHCLIENT" } });
    fireEvent.change(inputs[2], { target: { value: "branchhook" } });
    const secrets = document.querySelectorAll<HTMLInputElement>('input[type="password"]');
    fireEvent.change(secrets[0], { target: { value: "client-secret-123" } });
    fireEvent.change(secrets[1], { target: { value: "hookpass123" } });
    fireEvent.click(screen.getByRole("button", { name: /Save and verify/ }));
    await waitFor(() => expect(calls.save.length).toBe(1));
    const sent = calls.save[0] as { tenantId: string; branchId: string; body: Record<string, unknown> };
    expect(sent.branchId).toBe("brn_1");
    expect(sent.body.provider).toBeUndefined();
    expect(sent.body.clientId).toBe("M22BRANCHCLIENT");
    expect(sent.body.webhookPassword).toBe("hookpass123");
  });
});
