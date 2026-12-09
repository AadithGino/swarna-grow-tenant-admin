import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LegalPage } from "./legal-page";

afterEach(() => vi.restoreAllMocks());

describe("LegalPage", () => {
  it("renders the jeweller's document and tabs", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        data: {
          kind: "terms",
          title: "Terms and Conditions",
          source: "TEMPLATE",
          html: "<h1>Terms and Conditions</h1><h2>Gold savings schemes</h2><p>Rules.</p>",
          updatedAt: null,
          tenant: { code: "PONNU", name: "Ponnu Jewellers", logoUrl: null, primaryColor: "#1f4e79", supportNumber: "9876543210", email: null },
        },
      }), { status: 200, headers: { "content-type": "application/json" } }),
    );
    render(<LegalPage tenantCode="ponnu" kind="terms" />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Gold savings schemes" })).toBeInTheDocument());
    expect(screen.getAllByText("Ponnu Jewellers").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /Privacy Policy/ })).toHaveAttribute("href", "/legal/PONNU/privacy");
  });

  it("shows not found for an unknown code", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 404 }));
    render(<LegalPage tenantCode="nope" kind="privacy" />);
    await waitFor(() => expect(screen.getByText("Page not found")).toBeInTheDocument());
  });
});
