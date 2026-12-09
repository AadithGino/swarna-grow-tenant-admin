import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/src/hooks/use-acting-branch-id", () => ({ useActingBranchId: () => undefined }));
const perms = vi.hoisted(() => ({ list: ["*"] as string[] }));
vi.mock("@/src/store/hooks", () => ({
  useAppSelector: (select: (s: unknown) => unknown) => select({ session: { session: { user: { id: "u1", permissions: perms.list } } } }),
}));
const search = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock("@/src/store/api/admin-api", () => ({
  useGetGlobalSearchQuery: () => ({ data: search.data, isFetching: false }),
}));

import { GlobalSearchDialog, matchQuickActions } from "@/src/components/layout/global-search-dialog";
import { recordRecentCustomer } from "@/src/lib/recent-customers";

beforeEach(() => {
  cleanup();
  push.mockReset();
  localStorage.clear();
  perms.list = ["*"];
  search.data = undefined;
});

describe("⌘K quick actions", () => {
  it("matches actions by words and hides ones you can't do", () => {
    const all = (p?: string) => Boolean(p || true);
    expect(matchQuickActions("collect", all)[0].id).toBe("collect");
    expect(matchQuickActions("new customer", all).map((a) => a.id)).toContain("new-customer");
    expect(matchQuickActions("upi", all).map((a) => a.id)).toEqual(["collect"]);
    const viewer = (p?: string) => !p || p === "scheme.read";
    expect(matchQuickActions("", viewer).map((a) => a.id)).toEqual(["dues"]);
  });

  it("shows actions and recently opened customers when empty, and opens them", () => {
    recordRecentCustomer({ id: "cus_9", name: "Anjali Nair", subtitle: "CUS-10482 · +91 98470 12345" });
    render(<GlobalSearchDialog open onOpenChange={() => {}} query="" onQueryChange={() => {}} />);
    expect(screen.getByText("Quick actions")).toBeTruthy();
    expect(screen.getByText("Recently opened")).toBeTruthy();
    fireEvent.click(screen.getByText("Create customer"));
    expect(push).toHaveBeenCalledWith("/customers?action=create");
    fireEvent.click(screen.getByRole("button", { name: /Collect/ }));
    expect(push).toHaveBeenLastCalledWith("/customers/cus_9?action=collect");
  });

  it("puts a Collect button on customer search results", () => {
    search.data = { groups: [{ kind: "CUSTOMER", label: "Customers", items: [{ kind: "CUSTOMER", id: "cus_2", title: "Ramesh S", subtitle: "+91 98956 23456", href: "/customers/cus_2" }] }] };
    render(<GlobalSearchDialog open onOpenChange={() => {}} query="ramesh" onQueryChange={() => {}} />);
    expect(screen.getByText("Ramesh S")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Collect/ }));
    expect(push).toHaveBeenCalledWith("/customers/cus_2?action=collect");
  });

  it("hides Collect for staff who can't record payments", () => {
    perms.list = ["customer.read"];
    search.data = { groups: [{ kind: "CUSTOMER", label: "Customers", items: [{ kind: "CUSTOMER", id: "cus_2", title: "Ramesh S", subtitle: null, href: "/customers/cus_2" }] }] };
    render(<GlobalSearchDialog open onOpenChange={() => {}} query="ramesh" onQueryChange={() => {}} />);
    expect(screen.queryByRole("button", { name: /Collect/ })).toBeNull();
  });

  it("says 'Showing results for' when the text had a spelling mistake", () => {
    search.data = { query: "anjly", suggestion: "Anjali Nair", groups: [{ kind: "CUSTOMER", label: "Customers", items: [{ kind: "CUSTOMER", id: "cus_1", title: "Anjali Nair", subtitle: null, href: "/customers/cus_1" }] }] };
    render(<GlobalSearchDialog open onOpenChange={() => {}} query="anjly" onQueryChange={() => {}} />);
    expect(screen.getByTestId("search-suggestion").textContent).toContain("Anjali Nair");
  });
});
