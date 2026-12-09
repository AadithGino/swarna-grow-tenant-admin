"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, MessageSquareText, Smartphone } from "lucide-react";
import { Surface } from "@/src/components/common/page-parts";
import { DateRangeFilter } from "@/src/components/common/date-range-filter";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { percent } from "@/src/components/common/usage-charts";
import { OnlineSummaryBody, ReportAlerts } from "@/src/features/collections/online-payments-panel";
import { OtpEventsList, OtpUsageSummary } from "@/src/features/settings/otp-usage-panel";
import { money } from "@/src/lib/format";
import {
  useGetPlatformOnlinePaymentsQuery,
  useGetPlatformOtpUsageQuery,
  useGetPlatformTenantOnlinePaymentsQuery,
  useGetPlatformTenantOtpEventsQuery,
  useGetPlatformTenantOtpUsageQuery,
} from "@/src/store/api/platform-api";

const rupees = (paise: number) => money(Math.round(paise / 100));

function istToday() {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}
function daysAgo(n: number) {
  return new Date(Date.now() + 5.5 * 3_600_000 - n * 86_400_000).toISOString().slice(0, 10);
}

function usePlatformRange() {
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(istToday());
  const filter = (
    <DateRangeFilter
      label="Period"
      presetLabel="Last 30 days"
      from={from}
      to={to}
      onFromChange={setFrom}
      onToChange={setTo}
      onPreset={() => {
        setFrom(daysAgo(29));
        setTo(istToday());
      }}
    />
  );
  return { from, to, filter };
}

function AlertBadges({ count }: { count: number }) {
  if (!count) return <span className="text-muted-foreground">—</span>;
  return <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">{count} alert{count === 1 ? "" : "s"}</span>;
}

/** Platform dashboard: OTP usage and online payments across every jeweller. */
export function PlatformUsageOverview() {
  const { from, to, filter } = usePlatformRange();
  const otp = useGetPlatformOtpUsageQuery({ from, to });
  const pay = useGetPlatformOnlinePaymentsQuery({ from, to });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#2d191d]">OTP and online payments</h2>
        {filter}
      </div>

      <Surface
        icon={MessageSquareText}
        title="OTP usage"
        description={
          otp.data
            ? `${otp.data.totals.sent} SMS sent · ${percent(otp.data.totals.verifiedRate)} entered correctly${
                otp.data.estimatedPlatformCostPaise != null ? ` · about ${rupees(otp.data.estimatedPlatformCostPaise)} on the platform SMS account` : ""
              }`
            : "OTP SMS sent for each jeweller"
        }
      >
        {otp.isLoading ? (
          <div className="p-5"><PageSkeleton cards={1} /></div>
        ) : otp.isError || !otp.data ? (
          <div className="p-5"><QueryError error={otp.error} onRetry={otp.refetch} /></div>
        ) : (
          <div className="space-y-4 p-4 sm:p-5">
            <ReportAlerts alerts={otp.data.alerts} />
            {otp.data.tenants.length === 0 ? (
              <p className="text-sm text-muted-foreground">No OTPs in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr className="border-b border-[#efe5e1]">
                      <th className="py-2.5 pr-3 font-semibold">Jeweller</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Sent</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Entered</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Blocked</th>
                      <th className="px-3 py-2.5 font-semibold">SMS account</th>
                      <th className="py-2.5 pl-3 font-semibold">Alerts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f3ebe8] tabular-nums">
                    {otp.data.tenants.map((row) => (
                      <tr key={row.tenantId ?? "platform"}>
                        <td className="py-3 pr-3">
                          {row.tenantId ? (
                            <Link href={`/platform/tenants/${row.tenantId}/activity`} className="font-medium text-[var(--wine)] hover:underline">{row.name}</Link>
                          ) : (
                            <span className="font-medium">{row.name}</span>
                          )}
                          {row.tenantCode ? <span className="ml-2 text-xs text-muted-foreground">{row.tenantCode}</span> : null}
                        </td>
                        <td className="px-3 py-3 text-right">{row.sent}</td>
                        <td className="px-3 py-3 text-right">{percent(row.verifiedRate)}</td>
                        <td className="px-3 py-3 text-right">{row.blocked}</td>
                        <td className="px-3 py-3 text-xs">
                          {row.sentOnOwnAccount && row.sentOnPlatformAccount
                            ? "Both"
                            : row.sentOnOwnAccount
                              ? "Their own"
                              : row.sentOnPlatformAccount
                                ? "Platform"
                                : "—"}
                        </td>
                        <td className="py-3 pl-3"><AlertBadges count={row.alerts.length} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Surface>

      <Surface
        icon={Smartphone}
        title="Online payments"
        description={
          pay.data
            ? `${pay.data.totals.attempts} attempts · ${percent(pay.data.totals.successRate)} success · ${rupees(pay.data.totals.collectedPaise)} collected`
            : "PhonePe payments for each jeweller"
        }
      >
        {pay.isLoading ? (
          <div className="p-5"><PageSkeleton cards={1} /></div>
        ) : pay.isError || !pay.data ? (
          <div className="p-5"><QueryError error={pay.error} onRetry={pay.refetch} /></div>
        ) : (
          <div className="space-y-4 p-4 sm:p-5">
            <ReportAlerts alerts={pay.data.alerts} />
            {pay.data.tenants.length === 0 ? (
              <p className="text-sm text-muted-foreground">No online payments in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[44rem] text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr className="border-b border-[#efe5e1]">
                      <th className="py-2.5 pr-3 font-semibold">Jeweller</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Attempts</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Success</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Collected</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Webhook issues (24h)</th>
                      <th className="py-2.5 pl-3 font-semibold">Alerts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f3ebe8] tabular-nums">
                    {pay.data.tenants.map((row) => (
                      <tr key={row.tenantId}>
                        <td className="py-3 pr-3">
                          <Link href={`/platform/tenants/${row.tenantId}/activity`} className="font-medium text-[var(--wine)] hover:underline">{row.name}</Link>
                          {row.tenantCode ? <span className="ml-2 text-xs text-muted-foreground">{row.tenantCode}</span> : null}
                        </td>
                        <td className="px-3 py-3 text-right">{row.attempts}</td>
                        <td className="px-3 py-3 text-right">{percent(row.successRate)}</td>
                        <td className="px-3 py-3 text-right">{rupees(row.collectedPaise)}</td>
                        <td className="px-3 py-3 text-right">{row.webhooks.signatureFailed + row.webhooks.failed || "—"}</td>
                        <td className="py-3 pl-3"><AlertBadges count={row.alerts.length} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Surface>
    </div>
  );
}

/** Platform tenant detail → OTP & online payments tab. */
export function PlatformTenantActivity({ tenantId }: { tenantId: string }) {
  const { from, to, filter } = usePlatformRange();
  const otp = useGetPlatformTenantOtpUsageQuery({ tenantId, from, to });
  const pay = useGetPlatformTenantOnlinePaymentsQuery({ tenantId, from, to });
  const [mobile, setMobile] = useState("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const events = useGetPlatformTenantOtpEventsQuery({ tenantId, ...(mobile ? { mobile } : {}), ...(cursor ? { cursor } : {}) });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">{filter}</div>
      <section className="space-y-4">
        <h3 className="flex items-center gap-2 text-base font-bold text-[#2d191d]"><Smartphone className="size-4" /> Online payments</h3>
        {pay.isLoading ? <PageSkeleton cards={4} /> : pay.isError || !pay.data ? <QueryError error={pay.error} onRetry={pay.refetch} /> : <OnlineSummaryBody summary={pay.data} />}
      </section>
      <section className="space-y-4">
        <h3 className="flex items-center gap-2 text-base font-bold text-[#2d191d]"><MessageSquareText className="size-4" /> OTP usage</h3>
        {otp.isLoading ? <PageSkeleton cards={4} /> : otp.isError || !otp.data ? <QueryError error={otp.error} onRetry={otp.refetch} /> : <OtpUsageSummary usage={otp.data} />}
        <OtpEventsList
          page={events.data}
          loading={events.isLoading}
          onSearch={(value) => {
            setCursor(undefined);
            setMobile(value);
          }}
          onMore={events.data?.nextCursor ? () => setCursor(events.data?.nextCursor ?? undefined) : undefined}
          onLatest={cursor ? () => setCursor(undefined) : undefined}
        />
      </section>
      <Link href="/platform" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--wine)] hover:underline">
        All jewellers <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}
