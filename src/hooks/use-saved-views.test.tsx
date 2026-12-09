import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useMemo, useState } from "react";

vi.mock("@/src/store/hooks", () => ({
  useAppSelector: (select: (s: unknown) => unknown) => select({ session: { session: { user: { id: "u1" }, tenant: { id: "t1" } } } }),
}));

import { useSavedViews } from "@/src/hooks/use-saved-views";
import { SavedViewsMenu } from "@/src/components/common/saved-views-menu";

const DEFAULTS = { q: "", status: "ALL" };

function Page() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const views = useSavedViews({
    pageKey: "test",
    value: useMemo(() => ({ q, status }), [q, status]),
    defaults: DEFAULTS,
    apply: (next) => {
      if (next.q !== undefined) setQ(next.q);
      if (next.status !== undefined) setStatus(next.status);
    },
  });
  return (
    <div>
      <span data-testid="state">{`${q}|${status}`}</span>
      <button type="button" onClick={() => { setQ("anjali"); setStatus("OPEN"); }}>filter</button>
      <SavedViewsMenu
        views={views.views}
        activeView={views.activeView}
        isDefault={views.isDefault}
        onApply={views.applyView}
        onSave={views.saveView}
        onDelete={views.deleteView}
        onReset={views.reset}
      />
    </div>
  );
}

beforeEach(() => {
  cleanup();
  localStorage.clear();
});

describe("saved views", () => {
  it("brings back the last filters but not the search text", () => {
    const first = render(<Page />);
    fireEvent.click(screen.getByText("filter"));
    expect(screen.getByTestId("state").textContent).toBe("anjali|OPEN");
    first.unmount();
    render(<Page />);
    expect(screen.getByTestId("state").textContent).toBe("|OPEN");
  });

  it("saves, applies, deletes a named view and resets", () => {
    render(<Page />);
    fireEvent.click(screen.getByText("filter"));
    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    fireEvent.change(screen.getByLabelText("View name"), { target: { value: "Open tickets" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    expect(screen.getByRole("button", { name: "Saved views" }).textContent).toContain("Open tickets");

    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    fireEvent.click(screen.getByText("Reset filters"));
    expect(screen.getByTestId("state").textContent).toBe("|ALL");

    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    fireEvent.click(screen.getByText("Open tickets"));
    expect(screen.getByTestId("state").textContent).toBe("anjali|OPEN");

    fireEvent.click(screen.getByRole("button", { name: "Saved views" }));
    act(() => { fireEvent.click(screen.getByRole("button", { name: "Delete view Open tickets" })); });
    expect(screen.queryByText("Open tickets")).toBeNull();
  });
});
