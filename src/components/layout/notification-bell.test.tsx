import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { mockStaffNotifications } from "@/src/mocks/usage-report-mocks";

const toast = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast }));
const live = vi.hoisted(() => ({ handler: null as null | ((row: unknown) => void), chime: vi.fn() }));
vi.mock("@/src/lib/staff-realtime", () => ({
  subscribeStaffAlerts: (h: { onNotification: (row: unknown) => void; onStatus?: (c: boolean) => void }) => {
    live.handler = h.onNotification;
    h.onStatus?.(true);
    return () => {};
  },
  playAlertChime: live.chime,
}));
const api = vi.hoisted(() => ({ markRead: vi.fn(), markAll: vi.fn(), refetch: vi.fn(), data: null as unknown }));
vi.mock("@/src/store/api/admin-api", () => ({
  useGetStaffNotificationsQuery: () => ({ data: api.data, isLoading: false, refetch: api.refetch }),
  useMarkStaffNotificationReadMutation: () => [api.markRead],
  useMarkAllStaffNotificationsReadMutation: () => [api.markAll, { isLoading: false }],
}));

import { NotificationBell } from "@/src/components/layout/notification-bell";

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  api.data = mockStaffNotifications();
  localStorage.clear();
});

describe("notification bell", () => {
  it("shows the unread count and lists alerts by day", () => {
    render(<NotificationBell />);
    const bell = screen.getByRole("button", { name: /Notifications, 3 unread/ });
    expect(bell.textContent).toContain("3");
    fireEvent.click(bell);
    expect(screen.getByText("Today")).toBeTruthy();
    expect(screen.getByText("Earlier")).toBeTruthy();
    expect(screen.getByText("New support ticket from Anjali Nair")).toBeTruthy();
    expect(screen.getByText("Live")).toBeTruthy();
  });

  it("marks one read when opened, or all at once", () => {
    render(<NotificationBell />);
    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    fireEvent.click(screen.getByText("New support ticket from Anjali Nair"));
    expect(api.markRead).toHaveBeenCalledWith("snt_1");
    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    fireEvent.click(screen.getByRole("button", { name: /Mark all read/ }));
    expect(api.markAll).toHaveBeenCalled();
  });

  it("pops up a new support ticket live with a chime; payments stay quiet unless turned on", () => {
    render(<NotificationBell />);
    act(() => live.handler?.({ id: "x", type: "SUPPORT_TICKET_NEW", title: "New support ticket from Vivek J", body: "SG-1050", link: "/support?ticket=g1", read: false, createdAt: new Date().toISOString(), branchId: null }));
    expect(api.refetch).toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith("New support ticket from Vivek J", expect.objectContaining({ description: "SG-1050" }));
    expect(live.chime).toHaveBeenCalledTimes(1);

    act(() => live.handler?.({ id: "y", type: "ONLINE_PAYMENT_RECEIVED", title: "₹5,000 received online", body: null, link: null, read: false, createdAt: new Date().toISOString(), branchId: null }));
    expect(toast).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    fireEvent.click(screen.getByLabelText("Also pop up online payments as they arrive"));
    fireEvent.click(screen.getByRole("button", { name: "Turn alert sound off" }));
    act(() => live.handler?.({ id: "z", type: "ONLINE_PAYMENT_RECEIVED", title: "₹2,000 received online", body: null, link: null, read: false, createdAt: new Date().toISOString(), branchId: null }));
    expect(toast).toHaveBeenCalledTimes(2);
    expect(live.chime).toHaveBeenCalledTimes(1);
  });

  it("says you're caught up when there's nothing", () => {
    api.data = { items: [], unread: 0, nextCursor: null };
    render(<NotificationBell />);
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText(/all caught up/)).toBeTruthy();
  });
});
