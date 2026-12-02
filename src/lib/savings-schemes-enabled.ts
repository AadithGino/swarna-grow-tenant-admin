"use client";

import { useGetSettingsOperationsQuery } from "@/src/store/api/admin-api";

/** Gold savings plans are on unless the jeweller's operations explicitly turn them off. */
export function useSavingsSchemesEnabled() {
  const operations = useGetSettingsOperationsQuery();
  const schemesEnabled = operations.data
    ? operations.data.schemesEnabled !== false
    : true;
  return {
    schemesEnabled,
    loading: operations.isLoading && !operations.data,
  };
}
