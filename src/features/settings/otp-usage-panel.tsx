"use client";

import { useState } from "react";
import { MessageSquareText, Search, ShieldAlert, ShieldCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard, StatGrid, Surface } from "@/src/components/common/page-parts";
import { DateRangeFilter } from "@/src/components/common/date-range-filter";
import { EmptyState, PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { DailyStackedBars, percent } from "@/src/components/common/usage-charts";
import { ReportAlerts } from "@/src/features/collections/online-payments-panel";
import { defaultListRangeFrom, defaultListRangeTo } from "@/src/lib/list-date-range";
import { cn } from "@/lib/utils";
import type { OtpEventRow, OtpEventStatus, OtpEventsPage, OtpUsage } from "@/src/types/usage-reports";

export const OTP_STATUS: Record<OtpEventStatus, { label: string; className: string }> = {
  VERIFIED: { label: "Entered correctly", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  WAITING: { label: "Waiting", className: "border-sky-200 bg-sky-50 text-sky-800" },
  NOT_USED: { label: "Not used", className: "border-stone-200 bg-stone-50 text-stone-700" },
  TOO_MANY_WRONG: { label: "Too many wrong tries", className: "border-red-200 bg-red-50 text-red-700" },
  RATE_LIMITED: { label: "Blocked: too many requests", className: "border-amber-200 bg-amber-50 text-amber-800" },
  COOLDOWN: { label: "Asked again too soon", className: "border-amber-200 bg-amber-50 text-amber-800" },
  FAILED: { label: "SMS failed", className: "border-red-200 bg-red-50 text-red-700" },
  NOT_CONFIGURED: { label: "SMS not set up", className: "border-red-200 bg-red-50 text-red-700" },
  ERROR: { label: "Error", className: "border-red-200 bg-red-50 text-red-700" },
};

const SMS_ACCOUNT: Record<NonNullable<OtpUsage["smsAccount"]>, string> = {
  OWN: "Sent from your own SMS account",
  PLATFORM: "Sent from the Swarna Grow SMS account",
  NONE: "SMS is in test mode (no real messages)",
};

function when(value: string) {
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

export function OtpUsageSummary({ usage }: { usage: OtpUsage }) {
  const t = usage.totals;
  const delivered = t.sent + t.reused;
  return (
    <div className="space-y-5">
      <ReportAlerts alerts={usage.alerts} />
      <StatGrid columns={4}>
        <StatCard icon={Send} label="OTP SMS sent" value={t.sent} detail={`${t.requested} requests in total`} />
        <StatCard
          icon={ShieldCheck}
          tone="green"
          label="Entered correctly"
          value={percent(t.verifiedRate)}
          detail={`${t.verified} of ${delivered} codes`}
        />
        <StatCard icon={ShieldAlert} tone={t.blocked > 0 ? "gold" : "cream"} label="Blocked" value={t.blocked} detail="Too many requests or asked again too soon" />
        <StatCard icon={MessageSquareText} tone={t.failed > 0 ? "red" : "cream"} label="SMS failed" value={t.failed} detail={`${t.wrongAttempts} wrong codes typed`} />
      </StatGrid>
      {t.requested === 0 ? (
        <Surface>
          <div className="p-6">
            <EmptyState title="No OTPs in this period" detail="Customer login, sign-up and password reset codes will show here." />
          </div>
        </Surface>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <Surface title="OTPs by day" description="Codes sent, and how many were entered correctly">
            <div className="p-4 sm:p-5">
              <DailyStackedBars
                data={usage.daily.map((row) => ({ day: row.day, verified: row.verified, other: Math.max(0, row.sent + row.reused - row.verified), blocked: row.blocked }))}
                series={[
                  { key: "verified", label: "Entered correctly", color: "#27845a" },
                  { key: "other", label: "Not entered", color: "#e4c277" },
                  { key: "blocked", label: "Blocked", color: "#a44a61" },
                ]}
              />
            </div>
          </Surface>
          <Surface title="What they were for">
            <ul className="divide-y divide-[#f3ebe8]">
              {usage.byPurpose.map((row) => (
                <li key={row.purpose} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <span className="min-w-0 flex-1 font-medium">{row.label}</span>
                  <span className="tabular-nums text-muted-foreground">{row.sent} sent</span>
                  <span className="w-16 text-right font-semibold tabular-nums">{percent(row.verifiedRate)}</span>
                </li>
              ))}
            </ul>
          </Surface>
        </div>
      )}
    </div>
  );
}

export function OtpEventsList({
  page,
  loading,
  onSearch,
  onMore,
  onLatest,
}: {
  page: OtpEventsPage | undefined;
  loading: boolean;
  onSearch: (mobile: string) => void;
  onMore?: () => void;
  onLatest?: () => void;
}) {
  const [mobile, setMobile] = useState("");
  const digits = mobile.replace(/\D/g, "");
  const canSearch = digits.length === 0 || digits.length >= 10;
  return (
    <Surface
      title="Recent OTPs"
      description="Numbers are shown masked. Search by a full mobile number to check one customer."
      action={
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSearch) onSearch(digits);
          }}
        >
          <Input
            value={mobile}
            onChange={(event) => setMobile(event.target.value)}
            inputMode="numeric"
            placeholder="Mobile number"
            aria-label="Search by mobile number"
            className="h-9 w-44 rounded-xl"
          />
          <Button type="submit" size="sm" variant="outline" disabled={!canSearch}>
            <Search /> Search
          </Button>
        </form>
      }
    >
      {loading ? (
        <div className="p-5"><PageSkeleton cards={1} /></div>
      ) : !page?.items.length ? (
        <p className="p-5 text-sm text-muted-foreground">No OTPs found.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-[#efe5e1]">
                <th className="px-5 py-2.5 font-semibold">When</th>
                <th className="px-3 py-2.5 font-semibold">Mobile</th>
                <th className="px-3 py-2.5 font-semibold">For</th>
                <th className="px-5 py-2.5 font-semibold">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f3ebe8]">
              {page.items.map((row: OtpEventRow) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap px-5 py-3">{when(row.at)}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-[0.82rem]">{row.mobile ?? "—"}</td>
                  <td className="px-3 py-3">{row.purposeLabel}</td>
                  <td className="px-5 py-3">
                    <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium", OTP_STATUS[row.status]?.className)}>
                      {OTP_STATUS[row.status]?.label ?? row.status}
                    </span>
                    {row.wrongAttempts > 0 && row.status !== "TOO_MANY_WRONG" ? (
                      <span className="ml-2 text-xs text-muted-foreground">{row.wrongAttempts} wrong</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(page?.nextCursor && onMore) || onLatest ? (
        <div className="flex gap-2 border-t border-[#efe5e1] px-5 py-3">
          {onLatest ? <Button type="button" variant="ghost" size="sm" onClick={onLatest}>Back to newest</Button> : null}
          {page?.nextCursor && onMore ? <Button type="button" variant="outline" size="sm" onClick={onMore}>Older OTPs</Button> : null}
        </div>
      ) : null}
    </Surface>
  );
}

/** Settings → OTP usage: how many OTPs customers were sent and whether they worked. */
export function OtpUsagePanel({
  useUsage,
  useEvents,
}: {
  useUsage: (args: { from: string; to: string }) => { data?: OtpUsage; isLoading: boolean; isError: boolean; error?: unknown; refetch: () => void };
  useEvents: (args: { mobile?: string; cursor?: string }) => { data?: OtpEventsPage; isLoading: boolean; isFetching?: boolean };
}) {
  const [from, setFrom] = useState(defaultListRangeFrom());
  const [to, setTo] = useState(defaultListRangeTo());
  const [mobile, setMobile] = useState("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const usage = useUsage({ from, to });
  const events = useEvents({ ...(mobile ? { mobile } : {}), ...(cursor ? { cursor } : {}) });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {usage.data?.smsAccount ? SMS_ACCOUNT[usage.data.smsAccount] : "OTP codes sent by SMS for customer login, sign-up and password reset."}
        </p>
        <DateRangeFilter
          label="Period"
          from={from}
          to={to}
          onFromChange={setFrom}
          onToChange={setTo}
          onPreset={() => {
            setFrom(defaultListRangeFrom());
            setTo(defaultListRangeTo());
          }}
        />
      </div>
      {usage.isLoading ? (
        <PageSkeleton cards={4} />
      ) : usage.isError || !usage.data ? (
        <QueryError error={usage.error} onRetry={usage.refetch} />
      ) : (
        <OtpUsageSummary usage={usage.data} />
      )}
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
    </div>
  );
}
