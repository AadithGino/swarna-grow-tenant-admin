"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowRight, CircleCheck, Clock3, IndianRupee, Smartphone, XCircle } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatCard, StatGrid, Surface } from "@/src/components/common/page-parts";
import { EmptyState, PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { DailyStackedBars, percent } from "@/src/components/common/usage-charts";
import { money } from "@/src/lib/format";
import { useGetGatewayAccountsQuery, useGetOnlinePaymentsSummaryQuery } from "@/src/store/api/admin-api";
import type { OnlineCounts, OnlinePaymentsSummary, ReportAlert } from "@/src/types/usage-reports";

const rupees = (paise: number) => money(Math.round(paise / 100));

export function ReportAlerts({ alerts }: { alerts: ReportAlert[] }) {
  if (!alerts.length) return null;
  return (
    <div className="space-y-2" role="status">
      {alerts.map((alert) => (
        <div key={`${alert.code}-${alert.tenantId ?? ""}`} className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            {alert.name ? <strong>{alert.name}: </strong> : null}
            {alert.message}
          </p>
        </div>
      ))}
    </div>
  );
}

function CountsTable({ rows }: { rows: Array<OnlineCounts & { key: string; label: string }> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr className="border-b border-[#efe5e1]">
            <th className="px-5 py-2.5 font-semibold">Where</th>
            <th className="px-3 py-2.5 text-right font-semibold">Attempts</th>
            <th className="px-3 py-2.5 text-right font-semibold">Paid</th>
            <th className="px-3 py-2.5 text-right font-semibold">Failed</th>
            <th className="px-3 py-2.5 text-right font-semibold">Success rate</th>
            <th className="px-5 py-2.5 text-right font-semibold">Collected</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f3ebe8] tabular-nums">
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="px-5 py-3 font-medium">{row.label}</td>
              <td className="px-3 py-3 text-right">{row.attempts}</td>
              <td className="px-3 py-3 text-right">{row.success}</td>
              <td className="px-3 py-3 text-right">{row.failed}</td>
              <td className="px-3 py-3 text-right">{percent(row.successRate)}</td>
              <td className="px-5 py-3 text-right font-semibold">{rupees(row.collectedPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Collections → Online payments: how PhonePe checkouts are doing for the selected period. */
export function OnlinePaymentsPanel({ from, to, branchId }: { from: string; to: string; branchId?: string }) {
  const accounts = useGetGatewayAccountsQuery();
  const accountOptions = accounts.data ?? [];
  const [accountKey, setAccountKey] = useState("ALL");
  const query = useGetOnlinePaymentsSummaryQuery({
    from,
    to,
    ...(branchId ? { branchId } : {}),
    ...(accountKey !== "ALL" ? { gatewayAccountKey: accountKey } : {}),
  });

  if (query.isLoading) return <PageSkeleton cards={4} />;
  if (query.isError || !query.data) return <QueryError error={query.error} onRetry={query.refetch} />;

  return (
    <div className="space-y-5">
      {accountOptions.length > 1 ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-muted-foreground">PhonePe account</span>
          <Select value={accountKey} onValueChange={setAccountKey}>
            <SelectTrigger className="h-10 w-64 rounded-xl" aria-label="PhonePe account">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All accounts</SelectItem>
              {accountOptions.map((row) => (
                <SelectItem key={row.gatewayAccountKey} value={row.gatewayAccountKey}>{row.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <OnlineSummaryBody summary={query.data} stuckHref="/payments/needing-attention" />
    </div>
  );
}

/** The report itself; shared by the jeweller admin and the platform tenant page. */
export function OnlineSummaryBody({ summary: s, stuckHref }: { summary: OnlinePaymentsSummary; stuckHref?: string }) {
  const t = s.totals;
  return (
    <div className="space-y-5">
      <ReportAlerts alerts={s.alerts} />

      <StatGrid columns={4}>
        <StatCard icon={Smartphone} label="Online attempts" value={t.attempts} detail={`${t.pending} still pending`} />
        <StatCard
          icon={CircleCheck}
          tone="green"
          label="Success rate"
          value={percent(t.successRate)}
          detail={`${t.success} paid · ${t.failed} failed`}
        />
        <StatCard icon={IndianRupee} tone="gold" label="Collected online" value={rupees(t.collectedPaise)} detail="Successful PhonePe payments" />
        <StatCard
          icon={Clock3}
          tone={s.stuckPending.count > 0 ? "red" : "cream"}
          label="Stuck in pending"
          value={s.stuckPending.count}
          detail={`Pending over ${s.stuckPending.olderThanMinutes} minutes`}
          href={s.stuckPending.count > 0 ? stuckHref : undefined}
        />
      </StatGrid>

      {t.attempts === 0 ? (
        <Surface>
          <div className="p-6">
            <EmptyState title="No online payments in this period" detail="PhonePe payments from the app, payment links and the online store will show here." />
          </div>
        </Surface>
      ) : (
        <>
          <Surface title="Online payments by day" description="Paid, failed and still pending, by the day the customer started paying">
            <div className="p-4 sm:p-5">
              <DailyStackedBars
                data={s.daily}
                series={[
                  { key: "success", label: "Paid", color: "#27845a" },
                  { key: "failed", label: "Failed", color: "#a44a61" },
                  { key: "pending", label: "Pending", color: "#d59a16" },
                ]}
              />
            </div>
          </Surface>

          <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
            <Surface title="By where they paid" description="Success rate counts finished payments only">
              <CountsTable rows={s.bySource.map((row) => ({ ...row, key: row.source }))} />
            </Surface>
            <Surface title="Why payments failed" description="Most common reasons in this period">
              {s.failureReasons.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No failed payments in this period.</p>
              ) : (
                <ul className="divide-y divide-[#f3ebe8]">
                  {s.failureReasons.map((reason) => (
                    <li key={reason.code} className="flex items-center gap-3 px-5 py-3 text-sm">
                      <XCircle className="size-4 shrink-0 text-[var(--wine-mid)]" aria-hidden />
                      <span className="min-w-0 flex-1">{reason.label}</span>
                      <span className="font-semibold tabular-nums">{reason.count}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Surface>
          </div>

          {s.byAccount.length > 1 ? (
            <Surface title="By PhonePe account" description="Each branch account settles to its own bank">
              <CountsTable rows={s.byAccount.map((row) => ({ ...row, key: row.accountKey }))} />
            </Surface>
          ) : null}
        </>
      )}

      {s.stuckPending.count > 0 && stuckHref ? (
        <Link href={stuckHref} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--wine)] hover:underline">
          Review payments needing attention <ArrowRight className="size-4" />
        </Link>
      ) : null}
    </div>
  );
}
