"use client";

import { useState } from "react";
import { PageHeader, Surface } from "@/src/components/common/page-parts";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { useAppSelector } from "@/src/store/hooks";
import {
  useContactAiraSellQuoteMutation,
  useListAiraSellQuotesQuery,
} from "@/src/store/api/admin-api";

function when(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export function AiraSellQuotesPage() {
  const tenantCode = useAppSelector((s) => s.session.session?.tenant?.tenantCode);
  const [status, setStatus] = useState<"ALL" | "NEW" | "CONTACTED">("NEW");
  const query = useListAiraSellQuotesQuery(
    status === "ALL" ? undefined : { status },
    { skip: tenantCode !== "AIRA" },
  );
  const [contact, contactState] = useContactAiraSellQuoteMutation();

  if (tenantCode !== "AIRA") {
    return (
      <PageHeader
        eyebrow="Aira Gold"
        title="Sell quotes"
        description="This page is only for the Aira Gold shop."
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Aira Gold"
        title="Sell quotes"
        description="Quotes from the website. The amount payable is today’s AKGSMA 22K rate minus a 3% service charge."
        actions={
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Show</span>
            <select
              className="h-9 rounded-md border bg-background px-2"
              value={status}
              onChange={(event) => setStatus(event.target.value as "ALL" | "NEW" | "CONTACTED")}
            >
              <option value="NEW">New</option>
              <option value="CONTACTED">Contacted</option>
              <option value="ALL">All</option>
            </select>
          </label>
        }
      />
      {query.isLoading ? <PageSkeleton /> : null}
      {query.isError ? <QueryError error={query.error} onRetry={query.refetch} /> : null}
      {query.data ? (
        <Surface className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Mobile</th>
                <th className="px-4 py-3 font-medium">Gold</th>
                <th className="px-4 py-3 font-medium">22K rate</th>
                <th className="px-4 py-3 font-medium">Service charge</th>
                <th className="px-4 py-3 font-medium">They receive</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {query.data.quotes.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-muted-foreground" colSpan={7}>
                    No quotes in this list.
                  </td>
                </tr>
              ) : query.data.quotes.map((row) => (
                <tr key={row.id} className="border-b last:border-0">
                  <td className="px-4 py-3">{when(row.createdAt)}</td>
                  <td className="px-4 py-3">{row.mobile}</td>
                  <td className="px-4 py-3">{row.grams} g</td>
                  <td className="px-4 py-3">₹{row.ratePerGramRupees.toLocaleString("en-IN")}/g</td>
                  <td className="px-4 py-3">₹{row.serviceChargeRupees}</td>
                  <td className="px-4 py-3 font-medium">₹{row.payoutRupees}</td>
                  <td className="px-4 py-3">
                    {row.status === "NEW" ? (
                      <button
                        type="button"
                        className="rounded-md border px-2.5 py-1 text-xs font-medium"
                        disabled={contactState.isLoading}
                        onClick={() => contact(row.id)}
                      >
                        Mark contacted
                      </button>
                    ) : (
                      "Contacted"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
      ) : null}
    </div>
  );
}
