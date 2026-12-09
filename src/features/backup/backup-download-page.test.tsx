import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/src/config/env", () => ({ env: { apiBaseUrl: "https://api.example.com/api/v1" } }));

import { BackupDownloadPage } from "@/src/features/backup/backup-download-page";

const details = {
  shopName: "Ponnu Jewellers",
  kind: "WEEKLY",
  businessDate: "2026-12-07",
  dataAsOf: "2026-12-06T23:30:00.000Z",
  fileName: "SwarnaGrow-backup-PONNU-2026-12-07.zip",
  sizeBytes: 3_250_000,
  rowCounts: { customers: 1240, schemes: 1610, payments: 18420, store_orders: 37 },
  keptUntil: "2027-01-10T23:31:00.000Z",
};

function respond(status: number, body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
}

const assign = vi.fn();
beforeEach(() => {
  cleanup();
  assign.mockReset();
  Object.defineProperty(window, "location", { value: { ...window.location, assign }, writable: true });
});
afterEach(() => vi.unstubAllGlobals());

describe("backup download page", () => {
  it("shows the shop, the backup details and downloads through a fresh link", async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) =>
      init?.method === "POST" ? respond(200, { data: { url: "https://s3.example.com/signed" } }) : respond(200, { data: details }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<BackupDownloadPage code="abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG" />);
    expect(await screen.findByText("Ponnu Jewellers")).toBeTruthy();
    expect(screen.getByText(/Weekly backup/)).toBeTruthy();
    expect(screen.getByText("1,240")).toBeTruthy();
    expect(screen.getByText("18,420")).toBeTruthy();
    expect(screen.getByText("3.1 MB")).toBeTruthy();
    expect(screen.getByText(/kept until 11 January 2027/)).toBeTruthy();
    // Sheets without rows are left out of the preview.
    expect(screen.queryByText("Gold leases")).toBeNull();
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://api.example.com/api/v1/public/backups/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG");
    fireEvent.click(screen.getByRole("button", { name: /Download backup/ }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://s3.example.com/signed"));
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/download$/);
  });

  it("explains when the link is wrong or turned off", async () => {
    vi.stubGlobal("fetch", vi.fn(() => respond(404, { error: { code: "BACKUP_LINK_UNAVAILABLE" } })));
    render(<BackupDownloadPage code="abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG" />);
    expect(await screen.findByText("This backup link is turned off")).toBeTruthy();
  });

  it("says when a backup was removed after its keep period", async () => {
    vi.stubGlobal("fetch", vi.fn(() => respond(410, { error: { code: "BACKUP_REMOVED", details: { removedAt: "2026-12-15T21:00:00.000Z", businessDate: "2026-12-08" } } })));
    render(<BackupDownloadPage code="abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG" />);
    expect(await screen.findByText("This backup has been removed")).toBeTruthy();
    expect(screen.getByText(/The backup from 8 December 2026/)).toBeTruthy();
    expect(screen.getByText(/deleted on 16 December 2026/)).toBeTruthy();
  });
});
