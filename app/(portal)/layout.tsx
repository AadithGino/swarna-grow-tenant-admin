"use client";

import { useEffect } from "react";
import { useBrowserPathname } from "@/src/hooks/use-browser-pathname";
import { ensureCustomerIdentityLifecycle } from "@/src/lib/customer-identity-lifecycle";
import { AdminShell } from "@/src/components/layout/admin-shell";
import { PlatformShell } from "@/src/components/layout/platform-shell";
import { CustomerShell } from "@/src/components/customer/customer-shell";
import { CustomerIdentityProvider } from "@/src/components/customer/customer-identity-context";
import { CustomerTenantProvider } from "@/src/components/customer/customer-tenant-context";
import { AgentShell } from "@/src/components/agent/agent-shell";
import { CUSTOMER_ROUTE_SECTIONS } from "@/src/lib/customer-tenant";
import { useTenantAdminSessionGate } from "@/src/hooks/use-tenant-admin-session-ready";

function customerTenantSlugFromPath(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "customer" || !parts[1]) return null;
  if (CUSTOMER_ROUTE_SECTIONS.has(parts[1])) return null;
  return parts[1];
}

function isCustomerPortalPath(pathname: string): boolean {
  return pathname === "/customer" || pathname.startsWith("/customer/");
}

function isCustomerAuthSurface(pathname: string): boolean {
  if (
    pathname === "/customer/login" ||
    pathname === "/customer/onboarding" ||
    /^\/customer\/[^/]+\/(login|onboarding)\/?$/.test(pathname)
  ) {
    return true;
  }
  // Public payment links (tokenised) must not require customer login.
  if (
    pathname === "/pay" ||
    pathname.startsWith("/pay/") ||
    pathname === "/payment-return" ||
    pathname.startsWith("/payment-return/") ||
    /^\/customer\/[^/]+\/pay(\/|$)/.test(pathname)
  ) {
    return true;
  }
  return false;
}

/** Keeps sidebar + topbar mounted across in-app navigations (see [[...slug]] page). */
export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = useBrowserPathname();
  const tenantSession = useTenantAdminSessionGate();
  useEffect(() => {
    ensureCustomerIdentityLifecycle();
  }, []);
  if (pathname === "/login") return children;
  // Signed-out home is the public marketing landing (no admin chrome).
  if (pathname === "/" && tenantSession !== "signed-in") return children;
  if (pathname === "/platform/login") return children;
  if (pathname === "/agent/login") return children;
  // Public Demo Builder share links — branded splash, no admin/customer shell.
  if (pathname === "/demo" || pathname.startsWith("/demo/")) return children;
  // Public marketing landing page — full-bleed, no admin/customer shell.
  if (pathname === "/landing" || pathname.startsWith("/landing/")) return children;
  // Public payment deep links (no tenant/admin session required).
  if (pathname === "/pay" || pathname.startsWith("/pay/")) return children;
  if (pathname === "/payment-return" || pathname.startsWith("/payment-return/")) return children;
  // Public backup download page linked from backup emails (the link code is the key).
  if (pathname.startsWith("/backup/")) return children;
  // Public Terms / Privacy pages per jeweller (no login, no admin chrome).
  if (pathname.startsWith("/legal/")) return children;
  if (pathname === "/agent" || pathname.startsWith("/agent/")) {
    return <AgentShell>{children}</AgentShell>;
  }
  if (isCustomerPortalPath(pathname)) {
    const tenantSlug = customerTenantSlugFromPath(pathname);
    const inner = isCustomerAuthSurface(pathname) ? children : <CustomerShell>{children}</CustomerShell>;
    return (
      <CustomerTenantProvider tenantSlug={tenantSlug}>
        <CustomerIdentityProvider>{inner}</CustomerIdentityProvider>
      </CustomerTenantProvider>
    );
  }
  if (pathname.startsWith("/platform")) return <PlatformShell>{children}</PlatformShell>;
  return <AdminShell>{children}</AdminShell>;
}
