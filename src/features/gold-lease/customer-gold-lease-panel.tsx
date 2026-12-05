"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/src/components/common/page-parts";
import { QueryError } from "@/src/components/common/query-state";
import { istBusinessDateToday } from "@/src/lib/ist-business-date";
import { formatLeaseDate, formatLeaseGrams } from "@/src/lib/gold-lease";
import { useGetGoldLeaseCustomerOverviewQuery } from "@/src/store/api/admin-api";
import { useGoldLeaseAccess } from "./gold-lease-access";
import { StartLeaseDialog } from "./gold-lease-dialogs";
import { LeaseStatusBadge } from "./gold-lease-ui";

/** Gold Lease block on the customer detail page (Digital Gold tab). Renders nothing when unavailable. */
export function CustomerGoldLeasePanel({ customerId, customerName }: { customerId: string; customerName?: string }) {
  const access = useGoldLeaseAccess();
  const overview = useGetGoldLeaseCustomerOverviewQuery(customerId, { skip: !access.visible });
  const [startOpen, setStartOpen] = useState(false);
  if (!access.visible) return null;
  if (overview.isError) {
    return <QueryError title="Could not load gold leases" error={overview.error} onRetry={overview.refetch} />;
  }
  const data = overview.data;
  const minimum = Number(data?.settings.minQuantityUg ?? 0);
  const available = Number(data?.availableUg ?? 0);
  const canStart = Boolean(data?.canStart) && access.canManage && available >= minimum && minimum > 0;

  return (
    <Surface
      icon={Scale}
      title="Gold lease"
      description={
        data
          ? `Available to lease: ${formatLeaseGrams(available)} · minimum ${formatLeaseGrams(minimum)} · ${data.settings.monthlyPercent}% a month for ${data.settings.termMonths} months`
          : "Loading…"
      }
      action={
        access.canManage ? (
          <Button size="sm" onClick={() => setStartOpen(true)} disabled={!canStart} title={canStart ? undefined : "Not enough available gold, or leases are paused"}>
            <Plus /> Start lease
          </Button>
        ) : null
      }
      data-testid="admin-customer-gold-lease"
    >
      {overview.isLoading ? (
        <p className="px-5 py-6 text-sm text-[#8a7c80]">Loading…</p>
      ) : !data?.leases.length ? (
        <p className="px-5 py-6 text-sm text-[#8a7c80]">No gold leases yet.</p>
      ) : (
        <ul className="divide-y divide-[#f3eae7]">
          {data.leases.map((l) => (
            <li key={l.id}>
              <Link href={`/digital-metals/leases/${l.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-[#fbf8f6]">
                <div className="min-w-0">
                  <p className="font-semibold text-[#28161a]">
                    {l.leaseNumber} · {l.quantityDisplay}
                  </p>
                  <p className="text-xs text-[#8a7c80]">
                    {formatLeaseDate(l.startDate)} → {formatLeaseDate(l.maturityDate)} · bonus credited {l.bonusCredited.amountDisplay}
                    {l.dueUnpaidCount ? ` · ${l.dueUnpaidCount} due now` : ""}
                  </p>
                </div>
                <LeaseStatusBadge status={l.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data ? (
        <StartLeaseDialog
          customerId={customerId}
          customerName={customerName}
          availableUg={data.availableUg}
          minQuantityUg={data.settings.minQuantityUg}
          today={istBusinessDateToday()}
          open={startOpen}
          onOpenChange={setStartOpen}
        />
      ) : null}
    </Surface>
  );
}
