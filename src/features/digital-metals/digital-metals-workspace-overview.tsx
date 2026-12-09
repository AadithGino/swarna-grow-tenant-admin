"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Banknote, Coins, Package, ShoppingCart } from "lucide-react";
import { StatCard, Surface } from "@/src/components/common/page-parts";
import { StatusBadge } from "@/src/components/common/status-badge";
import { Notice } from "@/src/components/admin-ui/detail-parts";
import {
  useGetDigitalMetalsBuyOrdersQuery,
  useGetDigitalMetalsCapabilityQuery,
  useGetDigitalMetalsPaymentExceptionsQuery,
  useGetDigitalMetalsPayablesQuery,
  useGetDigitalMetalsRedemptionFulfilmentQueueQuery,
  useGetDigitalMetalsRedemptionOrdersQuery,
  useGetDigitalMetalsSellOrdersQuery,
} from "@/src/store/api/admin-api";
import { DmCustomerCell, MetalPill, dmInr, dmInrShort, dmWeight, timeAgo } from "./digital-metals-admin-ui";
import { SetupFlow } from "@/src/components/admin-ui/setup-flow";
import { digitalGoldSetupSteps } from "@/src/lib/setup-steps";

type ActivityRow = {
  id: string;
  kind: "BUY" | "SELL" | "REDEMPTION";
  status: string;
  metal?: string;
  quantityUg?: string;
  amountPaise?: number;
  createdAt?: string | null;
  customer?: { id?: string; name?: string; mobile?: string; customerNumber?: string } | null;
};

const ACTIVITY_KIND_LABEL = {
  BUY: "Bought",
  SELL: "Sold",
  REDEMPTION: "Redeemed",
} as const;

function activityHref(row: ActivityRow) {
  if (row.kind === "BUY") return `/digital-metals/purchases/${row.id}`;
  if (row.kind === "SELL") return `/digital-metals/sells/${row.id}`;
  return `/digital-metals/redemption/orders/${row.id}`;
}

/** Action-queue tiles + latest activity for the Digital Gold overview. */
export function DigitalMetalsWorkspaceOverview({ workspaceVisible }: { workspaceVisible: boolean }) {
  const capability = useGetDigitalMetalsCapabilityQuery(undefined, { skip: !workspaceVisible });
  const pendingSells = useGetDigitalMetalsSellOrdersQuery(
    { status: "PAYABLE_OPEN", limit: 20 },
    { skip: !workspaceVisible },
  );
  const paymentExceptions = useGetDigitalMetalsPaymentExceptionsQuery(undefined, { skip: !workspaceVisible });
  const fulfilment = useGetDigitalMetalsRedemptionFulfilmentQueueQuery(undefined, { skip: !workspaceVisible });
  const payables = useGetDigitalMetalsPayablesQuery(undefined, { skip: !workspaceVisible });
  const recentBuys = useGetDigitalMetalsBuyOrdersQuery({ limit: 8 }, { skip: !workspaceVisible });
  const recentSells = useGetDigitalMetalsSellOrdersQuery({ limit: 8 }, { skip: !workspaceVisible });
  const recentRedemptions = useGetDigitalMetalsRedemptionOrdersQuery({ limit: 8 }, { skip: !workspaceVisible });

  if (!workspaceVisible) return null;

  const pendingCount = pendingSells.data?.items?.length ?? 0;
  const exceptionCount = paymentExceptions.data?.items?.length ?? 0;
  const fulfilmentCount = fulfilment.data?.items?.length ?? 0;
  const openPayables = (payables.data?.items ?? []) as { outstandingPaise?: number }[];
  const payableOutstandingPaise = openPayables.reduce((sum, p) => sum + Number(p.outstandingPaise ?? 0), 0);
  const blockers = capability.data?.blockers ?? [];
  const cap = capability.data as
    | { tenantEnabled?: boolean; enabled?: boolean; assets?: unknown[]; taxProfileApproved?: boolean; termsVersion?: string | number | null }
    | undefined;
  // If every setup step is done but the server still reports blockers, list them as they are.
  const setupLooksDone = digitalGoldSetupSteps({
    tenantEnabled: Boolean(cap?.tenantEnabled ?? cap?.enabled),
    assets: (cap?.assets ?? []) as never,
    taxProfileApproved: cap?.taxProfileApproved === true,
    termsVersion: (cap?.termsVersion ?? null) as string | null,
  }).every((step) => step.done);

  const activity: ActivityRow[] = [
    ...((recentBuys.data?.items ?? []) as Record<string, unknown>[]).map((o) => ({
      id: String(o.id),
      kind: "BUY" as const,
      status: String(o.status ?? ""),
      metal: o.metal as string | undefined,
      quantityUg: o.quantityUg as string | undefined,
      amountPaise: Number(o.totalPayablePaise ?? 0),
      createdAt: o.createdAt as string | undefined,
      customer: o.customer as ActivityRow["customer"],
    })),
    ...((recentSells.data?.items ?? []) as Record<string, unknown>[]).map((o) => ({
      id: String(o.id),
      kind: "SELL" as const,
      status: String(o.status ?? ""),
      metal: o.metal as string | undefined,
      quantityUg: o.quantityUg as string | undefined,
      amountPaise: Number(o.settlementPaise ?? o.netPayablePaise ?? 0),
      createdAt: (o.executedAt ?? o.createdAt) as string | undefined,
      customer: o.customer as ActivityRow["customer"],
    })),
    ...((recentRedemptions.data?.items ?? []) as Record<string, unknown>[]).map((o) => ({
      id: String(o.id),
      kind: "REDEMPTION" as const,
      status: String(o.status ?? ""),
      metal: o.metal as string | undefined,
      quantityUg: o.quantityUg as string | undefined,
      amountPaise: Number(o.chargeTotalPaise ?? 0),
      createdAt: (o.createdAt ?? o.updatedAt) as string | undefined,
      customer: o.customer as ActivityRow["customer"],
    })),
  ];
  const byKind = {
    BUY: activity.filter((row) => row.kind === "BUY"),
    SELL: activity.filter((row) => row.kind === "SELL"),
    REDEMPTION: activity.filter((row) => row.kind === "REDEMPTION"),
  };
  const latest = (["BUY", "SELL", "REDEMPTION"] as const)
    .flatMap((kind) =>
      [...byKind[kind]]
        .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")))
        .slice(0, 4),
    )
    .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));

  return (
    <div className="space-y-6" data-testid="digital-metals-workspace-overview">
      <section aria-labelledby="dm-needs-you" className="space-y-3">
      <h2 id="dm-needs-you" className="text-[0.95rem] font-semibold text-ink">Needs you</h2>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 xl:grid-cols-4">
        <StatCard
          href="/digital-metals/sells"
          label="Sell payments pending"
          value={String(pendingCount)}
          loading={pendingSells.isLoading}
          detail="Accepted sales awaiting payment"
          icon={Coins}
          tone={pendingCount ? "gold" : "wine"}
        />
        <StatCard
          href="/payments/needing-attention"
          label="Payment exceptions"
          value={String(exceptionCount)}
          loading={paymentExceptions.isLoading}
          detail="Late or duplicate payments to reconcile"
          icon={ShoppingCart}
          tone={exceptionCount ? "red" : "wine"}
        />
        <StatCard
          href="/digital-metals/redemption/fulfilment"
          label="Coins to hand over"
          value={String(fulfilmentCount)}
          loading={fulfilment.isLoading}
          detail="Paid redemptions in the fulfilment queue"
          icon={Package}
          tone="cream"
        />
        <StatCard
          href="/digital-metals/payouts"
          label="Owed to customers"
          value={dmInrShort(payableOutstandingPaise)}
          loading={payables.isLoading}
          detail={`${openPayables.length} open payable${openPayables.length === 1 ? "" : "s"} after executed sales`}
          icon={Banknote}
          tone="green"
        />
      </div>
      </section>

      {blockers.length > 0 ? (
        <SetupFlow
          tour="dm-setup"
          title="Customers can't trade yet"
          description="Four steps before customers can buy and sell. Each saves on its own."
          steps={digitalGoldSetupSteps({
            tenantEnabled: Boolean(cap?.tenantEnabled ?? cap?.enabled),
            assets: (cap?.assets ?? []) as never,
            taxProfileApproved: cap?.taxProfileApproved === true,
            termsVersion: (cap?.termsVersion ?? null) as string | null,
          })}
        />
      ) : null}
      {blockers.length > 0 && setupLooksDone ? (
        <Notice tone="amber" icon={AlertTriangle} title="Still blocked">
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {blockers.slice(0, 6).map((b) => (
              <li key={`${b.code}-${b.message}`}>{b.message}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <Surface
        title="Latest activity"
        description="Newest buys, sells, and physical redemptions"
        action={
          <Link href="/digital-metals/purchases" className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--wine-hover)] hover:underline">
            All purchases <ArrowRight className="size-3.5" />
          </Link>
        }
      >
        {latest.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[#7a6d70]">No customer activity yet.</p>
        ) : (
          <ul className="divide-y divide-[#f3eae7]">
            {latest.map((row) => (
              <li key={`${row.kind}-${row.id}`}>
                <Link
                  href={activityHref(row)}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3 transition-colors hover:bg-[#fcf6f4] sm:grid-cols-[minmax(0,1.3fr)_6.5rem_minmax(0,1fr)_11rem]"
                >
                  <DmCustomerCell customer={row.customer} fallbackId={row.id} />
                  <span
                    className={`hidden w-fit rounded-full px-2 py-0.5 text-xs font-bold sm:inline-flex ${
                      row.kind === "BUY"
                        ? "bg-emerald-50 text-emerald-700"
                        : row.kind === "SELL"
                          ? "bg-sky-50 text-sky-700"
                          : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {ACTIVITY_KIND_LABEL[row.kind]}
                  </span>
                  <span className="hidden items-center gap-2 text-sm text-[#5c4a4e] sm:flex">
                    <MetalPill metal={row.metal} />
                    <span className="tabular-nums">{dmWeight(row.quantityUg)}</span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="text-sm font-bold tabular-nums text-[#28161a]">{dmInr(row.amountPaise)}</span>
                    <span className="flex items-center gap-2 whitespace-nowrap text-xs text-ink-faint">
                      <StatusBadge status={row.status} className="py-0 text-[0.68rem]" />
                      {timeAgo(row.createdAt)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </div>
  );
}
