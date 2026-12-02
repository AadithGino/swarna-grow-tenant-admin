"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useCustomerTenant } from "@/src/components/customer/customer-tenant-context";
import { customerPath } from "@/src/lib/customer-tenant";
import { useCustomerPortalCapabilities } from "@/src/lib/customer-portal-capabilities";

/** Blocks scheme customer screens when the jeweller only runs the shop. */
export function CustomerSchemesGate({ children }: { children: React.ReactNode }) {
  const { schemesEnabled } = useCustomerPortalCapabilities();
  const { tenantSlug, tenant } = useCustomerTenant();
  if (schemesEnabled) return children;
  const jeweller = tenant?.displayName ?? tenant?.appDisplayName ?? "This jeweller";
  return (
    <div className="mx-auto max-w-lg rounded-[1.4rem] border bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-black">Savings schemes are not offered</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        {jeweller} uses this app for the online shop.
      </p>
      <Button asChild className="mt-6 rounded-xl text-white" style={{ background: "var(--customer-primary, #730321)" }}>
        <Link href={customerPath(tenantSlug, "shop")}>Browse the shop</Link>
      </Button>
    </div>
  );
}
