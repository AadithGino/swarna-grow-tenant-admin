import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const saved: unknown[] = [];
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/src/lib/form-api-error", () => ({ handleFormApiError: vi.fn() }));
vi.mock("@/src/components/common/permission-gate", () => ({ PermissionGate: ({ children }: { children: React.ReactNode }) => children }));
// The real query hook returns the same object between renders; the fake must too.
const overview = vi.hoisted(() => ({
  data: {
    settings: { enabled: false, recipients: [] as string[], frequency: "DAILY", updatedAt: null, updatedBy: null },
    emailReady: false,
    schedule: "Daily at 5:00 AM IST.",
    runs: [] as Array<Record<string, unknown>>,
  },
  isLoading: false,
  isError: false,
  refetch: () => {},
}));
vi.mock("@/src/store/api/admin-api", () => ({
  useGetDataBackupQuery: () => overview,
  useSaveDataBackupMutation: () => [(arg: unknown) => ({ unwrap: async () => { saved.push(arg); return {}; } }), { isLoading: false }],
  useRunDataBackupNowMutation: () => [() => ({ unwrap: async () => ({}) }), { isLoading: false }],
  useDownloadDataBackupMutation: () => [() => ({ unwrap: async () => ({}) })],
  useRevokeDataBackupLinkMutation: () => [() => ({ unwrap: async () => ({}) }), { isLoading: false }],
}));

import { DataBackupPanel, validateRecipients } from "@/src/features/settings/data-backup-panel";

beforeEach(() => {
  cleanup();
  saved.length = 0;
});

describe("data backup settings", () => {
  it("cleans up addresses like the server", () => {
    const result = validateRecipients(["Owner@Shop.in", " owner@shop.in ", "", "bad"], true);
    expect(result.recipients).toEqual(["owner@shop.in"]);
    expect(result.errors[3]).toBeTruthy();
    expect(validateRecipients([""], true).formError).toBeTruthy();
    expect(validateRecipients([""], false).formError).toBeUndefined();
  });

  it("warns when email is not set up and won't switch on without an address", async () => {
    render(<DataBackupPanel />);
    expect(screen.getByText(/not set up on the server/)).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Email backups" }));
    fireEvent.click(screen.getByRole("button", { name: /Save backup settings/ }));
    expect(saved).toEqual([]);
    expect(screen.getByText(/Add at least one email address/)).toBeTruthy();
  });

  it("saves addresses and frequency", async () => {
    render(<DataBackupPanel />);
    fireEvent.click(screen.getByRole("switch", { name: "Email backups" }));
    fireEvent.change(screen.getByLabelText("Email 1"), { target: { value: "Owner@Shop.in" } });
    fireEvent.click(screen.getByRole("button", { name: /Add email/ }));
    fireEvent.change(screen.getByLabelText("Email 2"), { target: { value: "ca@firm.in" } });
    fireEvent.click(screen.getByRole("button", { name: /Save backup settings/ }));
    await waitFor(() => expect(saved).toEqual([{ enabled: true, frequency: "DAILY", recipients: ["owner@shop.in", "ca@firm.in"] }]));
  });

  it("shows how long each backup is kept, and removed ones without a download", () => {
    const base = {
      trigger: "SCHEDULE", frequency: "DAILY", status: "SENT", recipients: ["owner@shop.in"], fileName: "b.zip",
      sizeBytes: 2_000_000, rowCounts: { customers: 10, payments: 20 }, linkRevokedAt: null, downloadCount: 1,
      lastDownloadedAt: null, recentDownloads: [], createdAt: "2026-12-07T23:30:00.000Z", sentAt: null, errorMessage: null,
    };
    overview.data.runs = [
      { ...base, id: "a", businessDate: "2026-12-07", retentionTier: "WEEKLY", keptUntil: "2027-01-10T23:31:00.000Z", removedAt: null, downloadable: true, linkActive: true },
      { ...base, id: "b", businessDate: "2026-11-30", retentionTier: "DAILY", keptUntil: "2026-12-06T23:31:00.000Z", removedAt: "2026-12-06T21:00:00.000Z", downloadable: false, linkActive: false },
    ];
    try {
      render(<DataBackupPanel />);
      expect(screen.getByText(/Weekly copy, kept until 11 Jan 2027/)).toBeTruthy();
      expect(screen.getByText(/Removed 7 Dec 2026/)).toBeTruthy();
      expect(screen.getByText(/Link ended with the file/)).toBeTruthy();
      expect(screen.getAllByRole("button", { name: /^Download$/ })).toHaveLength(1);
    } finally {
      overview.data.runs = [];
    }
  });
});
