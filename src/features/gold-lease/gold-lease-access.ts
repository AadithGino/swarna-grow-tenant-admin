"use client";

import { useAppSelector } from "@/src/store/hooks";
import { hasPermission } from "@/src/lib/permissions";
import { useGetGoldLeaseSummaryQuery } from "@/src/store/api/admin-api";

export const GOLD_LEASE_SECTION = "Digital Gold & Silver";

/**
 * Gold Lease is a per-jeweller custom module. The server decides: the summary endpoint answers 200
 * only when the tenant is entitled (or still has leases to service), 403 otherwise.
 */
export function useGoldLeaseAccess() {
  const user = useAppSelector((s) => s.session.session?.user);
  const canRead = hasPermission(user, "gold-lease.read");
  const summary = useGetGoldLeaseSummaryQuery(undefined, { skip: !canRead });
  return {
    canRead,
    canManage: hasPermission(user, "gold-lease.manage"),
    canEditSettings: hasPermission(user, "gold-lease.settings.write"),
    loading: canRead && summary.isLoading,
    visible: canRead && summary.isSuccess,
    summary: summary.data,
    summaryQuery: summary,
  };
}
