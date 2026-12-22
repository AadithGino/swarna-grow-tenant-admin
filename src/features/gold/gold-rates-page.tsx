"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Switch } from "@/components/ui/switch";
import { useAppSelector } from "@/src/store/hooks";
import { hasPermission } from "@/src/lib/permissions";
import { schemeGoldRateNotificationPreview } from "@/src/lib/gold-rate-notification-ui";
import { useExternalValueSync } from "@/src/hooks/use-external-value-sync";
import { Plus } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ActionDialog } from "@/src/components/common/action-dialog";
import { FormFieldError } from "@/src/components/common/form-field-error";
import { toastApiError } from "@/src/lib/api-error";
import {
  goldRateFormReady,
  liveGoldRatePerGramError,
  validateGoldEffectiveDate,
  validateGoldRatePerGram,
} from "@/src/lib/gold-rate-form-validation";
import { businessTodayYmd } from "@/src/lib/list-date-range";
import { cn } from "@/lib/utils";
import { PaginatedDataTable } from "@/src/components/common/paginated-data-table";
import {
  FieldLabel,
  Surface,
} from "@/src/components/common/page-parts";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import {
  useActingBranchId,
  useActingBranchKey,
} from "@/src/hooks/use-acting-branch-id";
import { formatDateTime, formatIsoDate, idempotencyKey, money } from "@/src/lib/format";
import { DataTable } from "@/src/components/common/data-table";
import { MoneyInput } from "@/src/components/common/amount-inputs";
import { rupeesInputToPaiseExact } from "@/src/lib/exact-money";
import { HeroStat, HeroStatusPill, SectionHero } from "@/src/components/admin-ui/section-hero";
import { emptyPageMeta } from "@/src/lib/cursor-pagination";
import { useCursorPagination } from "@/src/hooks/use-cursor-pagination";
import {
  useAddGoldRateMutation,
  useGetBranchesQuery,
  useGetGoldRateCurrentQuery,
  useGetGoldRateNotificationsQuery,
  useGetGoldRatesQuery,
} from "@/src/store/api/admin-api";
import { StatusBadge } from "@/src/components/common/status-badge";
import { CursorPagination } from "@/src/components/common/cursor-pagination";
import { RatesWorkspaceHub } from "@/src/components/dashboard/rates-workspace-hub";
import { AutoRateCard } from "@/src/features/rates/auto-rate-card";
import { RateSourceBadge } from "@/src/features/rates/rate-source-badge";

function trendLabel(row: {
  effectiveDate?: string | null;
  effectiveAt: string;
}) {
  if (row.effectiveDate && /^\d{4}-\d{2}-\d{2}$/.test(row.effectiveDate)) {
    const d = new Date(`${row.effectiveDate}T12:00:00`);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(row.effectiveAt)) {
    const d = new Date(`${row.effectiveAt.slice(0, 10)}T12:00:00`);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  }
  const t = Date.parse(row.effectiveAt);
  if (Number.isFinite(t)) return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  // Display strings like "14 Sep 2026, 09:00" → "14 Sep"
  return row.effectiveAt.split(",")[0].split(" ").slice(0, 2).join(" ").replace(/^0/, "");
}

/** "2026-12-06" or an ISO time → "6 Dec 2026" / "6 Dec 2026, 9:30 am". Other text passes through. */
function formatEffective(value: string | null | undefined) {
  if (!value || value === "—") return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatIsoDate(value);
  const t = Date.parse(value);
  return Number.isFinite(t) ? formatDateTime(value) : value;
}

export function GoldRatesPage() {
  const actingBranchId = useActingBranchId();
  const branchKey = useActingBranchKey();
  const user = useAppSelector((s) => s.session.session?.user);
  const canNotify = hasPermission(user, "message.send");
  const pager = useCursorPagination(8, `gold-history|${branchKey}`);
  const notifyPager = useCursorPagination(10, `gold-notify|${branchKey}`);
  const notifyQuery = useGetGoldRateNotificationsQuery(
    canNotify ? { ...notifyPager.queryParams } : undefined,
    { skip: !canNotify },
  );
  const query = useGetGoldRatesQuery({
    branchId: actingBranchId,
    ...pager.queryParams,
  });
  // Newest entries (always page 1) drive the cards and trend, so paging the
  // history table no longer changes "current", "change" or the chart.
  const latestQuery = useGetGoldRatesQuery({
    branchId: actingBranchId,
    limit: 15,
  });
  const currentQuery = useGetGoldRateCurrentQuery(
    actingBranchId ? { branchId: actingBranchId } : undefined,
  );
  const { data: branchesData } = useGetBranchesQuery({ limit: 100 });
  const branches = branchesData?.items ?? [];
  const [addRate] = useAddGoldRateMutation();
  const [rate, setRate] = useState(0);
  const [rateText, setRateText] = useState("");
  const [branch, setBranch] = useExternalValueSync(actingBranchId ?? "ALL");
  const [rateTouched, setRateTouched] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notifyCustomers, setNotifyCustomers] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const notifyItems = notifyQuery.data?.items ?? [];
  const notifyPage = {
    ...emptyPageMeta(),
    ...(notifyQuery.data?.meta as Partial<ReturnType<typeof emptyPageMeta>> | undefined),
    limit: notifyPager.limit,
  };
  const effectiveDate = businessTodayYmd();
  const notifyPreview = useMemo(() => {
    if (!notifyCustomers || !canNotify || !rate) return null;
    return schemeGoldRateNotificationPreview({
      ratePerGram: rate,
      effectiveDateYmd: effectiveDate,
      scheduled: effectiveDate > businessTodayYmd(),
    });
  }, [notifyCustomers, canNotify, rate, effectiveDate]);
  const rateError =
    rateTouched || rate > 0 ? liveGoldRatePerGramError(rate) : undefined;

  const history = useMemo(
    () => query.data?.history ?? [],
    [query.data?.history],
  );
  const page = query.data?.page ?? emptyPageMeta();
  const latest = useMemo(
    () => latestQuery.data?.history ?? [],
    [latestQuery.data?.history],
  );
  const historyCurrent = latestQuery.data?.current ?? query.data?.current;
  const liveCurrent = currentQuery.data;
  const currentIndex = Math.max(
    0,
    latest.findIndex(
      (r: { effectiveAt: string }) =>
        liveCurrent?.effectiveAt != null &&
        r.effectiveAt === liveCurrent.effectiveAt,
    ),
  );
  const currentEntry = latest[currentIndex] as
    | { enteredBy?: string; branch?: string; sourceKind?: string }
    | undefined;
  const currentSourceKind = currentEntry?.sourceKind ?? historyCurrent?.sourceKind;
  const current = {
    ratePerGram:
      liveCurrent?.ratePerGram ?? historyCurrent?.ratePerGram ?? 0,
    effectiveAt:
      liveCurrent?.effectiveAt ?? historyCurrent?.effectiveAt ?? "—",
    branch: currentEntry?.branch ?? historyCurrent?.branch ?? "All branches",
    enteredBy: currentEntry?.enteredBy ?? historyCurrent?.enteredBy ?? "—",
    isSetForToday:
      liveCurrent?.isSetForToday ?? historyCurrent?.isSetForToday ?? false,
  };

  const trend = useMemo(
    () =>
      [...latest]
        .reverse()
        .slice(-14)
        .map(
          (r: {
            effectiveAt: string;
            ratePerGram: number;
            effectiveDate?: string | null;
          }) => ({
            day: trendLabel(r),
            rate: r.ratePerGram,
          }),
        ),
    [latest],
  );

  const previousEntry = latest[currentIndex + 1] as
    | { ratePerGram?: number }
    | undefined;
  const previous = previousEntry?.ratePerGram ?? current.ratePerGram;
  const change = current.ratePerGram - previous;
  const changePct =
    previous > 0 ? Math.abs((change / previous) * 100).toFixed(2) : "0.00";

  // "Set today's rate" on the Today's rates page links here with ?publish=1.
  const searchParams = useSearchParams();
  const autoOpened = useRef(false);
  const ready = !query.isLoading && !currentQuery.isLoading;
  useEffect(() => {
    if (autoOpened.current || !ready || searchParams?.get("publish") !== "1") return;
    autoOpened.current = true;
    if (current.ratePerGram > 0) {
      setRateText(String(current.ratePerGram));
      setRate(current.ratePerGram);
    }
    setDialogOpen(true);
  }, [ready, searchParams, current.ratePerGram, setRateText]);

  if (query.isLoading) return <PageSkeleton />;
  if (query.isError || !query.data)
    return <QueryError error={query.error} onRetry={query.refetch} />;

  return (
    <>
      <SectionHero
        eyebrow="Money · Rates"
        title="Scheme gold rate"
        description="Today's 22K rate. Gold-weight scheme payments and scheme values use it. Store and digital gold have their own rates."
        status={
          current.ratePerGram > 0 ? (
            <HeroStatusPill tone={current.isSetForToday ? "live" : "paused"}>
              {current.isSetForToday ? "Set for today" : "Not updated today"}
            </HeroStatusPill>
          ) : (
            <HeroStatusPill tone="off">No rate yet</HeroStatusPill>
          )
        }
        actions={
          <ActionDialog
            open={dialogOpen}
            onOpenChange={(open) => {
              setDialogOpen(open);
              if (open && !rateText && current.ratePerGram > 0) {
                setRateText(String(current.ratePerGram));
                setRate(current.ratePerGram);
              }
              if (!open) {
                setRateTouched(false);
                setNotifyCustomers(false);
              }
            }}
            trigger={
              <Button
                data-tour="goldrate-add"
                onClick={() => {
                  if (!rateText && current.ratePerGram > 0) {
                    setRateText(String(current.ratePerGram));
                    setRate(current.ratePerGram);
                  }
                  setDialogOpen(true);
                }}
              >
                <Plus />
                Set today&apos;s rate
              </Button>
            }
            tourId="goldrate"
            title="Set today's scheme rate"
            description="Once published a rate can't be edited. Publish a new one if you need to correct it."
            actionLabel="Publish rate"
            submitDisabled={!goldRateFormReady(rate, effectiveDate) || submitting}
            onSubmit={async () => {
              if (submitting) return false;
              setRateTouched(true);
              const rateErr = validateGoldRatePerGram(rate);
              const dateErr = validateGoldEffectiveDate(effectiveDate);
              if (rateErr || dateErr) {
                toast.error(rateErr ?? dateErr);
                return false;
              }
              setSubmitting(true);
              try {
                const result = await addRate({
                  ratePerGram: rate,
                  branch,
                  effectiveDate,
                  idempotencyKey: idempotencyKey(),
                  ...(notifyCustomers && canNotify
                    ? { notification: { enabled: true } }
                    : {}),
                }).unwrap();
                toast.success("Gold rate published");
                const promo = (result as { notification?: Record<string, unknown> }).notification;
                if (promo?.enqueued || promo?.queued) {
                  toast.success("Customer notification queued");
                } else if (promo?.intentPersisted && promo?.enqueueError) {
                  toast.message("Notification saved — delivery pending");
                } else if (promo?.scheduled) {
                  toast.message("Notification scheduled for effective date");
                } else if (promo?.skipped && promo?.reason) {
                  toast.message("Notification skipped", { description: String(promo.reason) });
                }
                setDialogOpen(false);
                setNotifyCustomers(false);
              } catch (err) {
                toastApiError(err, "Could not publish gold rate");
                return false;
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <div className="grid gap-4">
              <div className="flex items-center justify-between rounded-xl bg-surface-soft px-4 py-3 text-sm">
                <span className="text-ink-muted">Applies from</span>
                <span className="font-semibold text-ink">Today, {formatIsoDate(effectiveDate)}</span>
              </div>
              <div>
                <FieldLabel>22K rate per gram</FieldLabel>
                <MoneyInput
                  value={rateText}
                  onValueChange={(next) => {
                    setRateTouched(true);
                    setRateText(next);
                    const paise = rupeesInputToPaiseExact(next);
                    setRate(paise != null ? paise / 100 : 0);
                  }}
                  className={cn(
                    "h-12 text-lg font-bold",
                    rateError && "border-red-600",
                  )}
                  aria-invalid={Boolean(rateError)}
                  placeholder="7,225.00"
                />
                <FormFieldError message={rateError} />
                {current.ratePerGram > 0 ? (
                  <p className="mt-1 text-xs text-ink-muted">Current rate {money(current.ratePerGram)}</p>
                ) : null}
              </div>
              <div>
                <FieldLabel>Applies to</FieldLabel>
                <Select value={branch} onValueChange={setBranch}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All branches</SelectItem>
                    {branches.map((b: { id: string; name: string }) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                A branch rate wins over the all-branches rate for customers of that branch.
              </p>
              {canNotify ? (
                <div className="flex items-center justify-between rounded-xl border p-4">
                  <div>
                    <p className="font-medium text-[#28161a]">Notify customers</p>
                    <p className="text-xs text-muted-foreground">
                      Send a push to customers when this rate goes live.
                    </p>
                  </div>
                  <Switch checked={notifyCustomers} onCheckedChange={setNotifyCustomers} />
                </div>
              ) : null}
              {notifyPreview ? (
                <div className="rounded-xl border border-[#eaded9] bg-[#faf6f1] p-4 text-sm">
                  <p className="font-semibold text-[#4c2631]">{notifyPreview.purpose}</p>
                  <p className="mt-2 font-medium">{notifyPreview.title}</p>
                  <p className="mt-1 text-muted-foreground">{notifyPreview.body}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{notifyPreview.scheduleNote}</p>
                </div>
              ) : null}
            </div>
          </ActionDialog>
        }
      >
        <HeroStat
          label="Rate per gram (22K)"
          value={current.ratePerGram > 0 ? money(current.ratePerGram) : "—"}
          detail={current.branch}
        />
        <HeroStat
          label="Change"
          value={previousEntry ? `${change >= 0 ? "+" : "−"}${money(Math.abs(change))}` : "—"}
          detail={previousEntry ? `${changePct}% vs the previous rate` : "No earlier rate to compare"}
        />
        <HeroStat
          label="Last set"
          value={formatEffective(current.effectiveAt)}
          detail={
            currentSourceKind === "NEBULA_AUTO"
              ? "Automatically from Nebula city rates"
              : currentSourceKind === "AKGSMA_AUTO"
              ? "Automatically from the AKGSMA board"
              : current.enteredBy !== "—"
                ? `by ${current.enteredBy}`
                : undefined
          }
        />
      </SectionHero>
      <AutoRateCard section="scheme" />
      <Surface title="Rate trend" description="Last 14 rates">
        <div className="h-[260px] p-5">
          {trend.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No rates yet for this branch.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ left: 8, right: 20 }}>
                <defs>
                  <linearGradient id="rateFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#730321" stopOpacity={0.22} />
                    <stop offset="1" stopColor="#730321" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#eadfda" />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={["dataMin - 80", "dataMax + 80"]}
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => money(Number(v))}
                />
                <Tooltip
                  formatter={(v) => money(Number(v))}
                  contentStyle={{ borderRadius: 12, borderColor: "#e4d7d2" }}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#730321"
                  strokeWidth={3}
                  fill="url(#rateFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Surface>
      <Surface title="Rate history" description="Every rate ever published. Rates can't be edited.">
        <PaginatedDataTable
          rows={history}
          page={page}
          pageIndex={pager.pageIndex}
          onNext={() => pager.goNext(page.nextCursor)}
          onPrevious={pager.goPrevious}
          canPrevious={pager.canPrevious}
          columns={[
            {
              key: "date",
              header: "Effective at",
              render: (r) => formatEffective(r.effectiveAt),
            },
            {
              key: "rate",
              header: "Rate / gram",
              render: (r) => <strong>{money(r.ratePerGram)}</strong>,
            },
            { key: "branch", header: "Applies to", render: (r) => r.branch },
            {
              key: "source",
              header: "Source",
              render: (r) => <RateSourceBadge kind={r.sourceKind} />,
            },
            {
              key: "by",
              header: "Entered by",
              render: (r) => (r.sourceKind === "NEBULA_AUTO" ? "Nebula city rate" : r.sourceKind === "AKGSMA_AUTO" ? "AKGSMA board" : r.enteredBy),
            },
            {
              key: "diff",
              header: "Change",
              render: (r) => {
                if (r.movement == null)
                  return <span className="text-muted-foreground">—</span>;
                const up = r.movement >= 0;
                return (
                  <span className={up ? "text-emerald-700" : "text-red-700"}>
                    {up ? "+" : "−"}
                    {money(Math.abs(r.movement))}
                  </span>
                );
              },
            },
          ]}
        />
      </Surface>
      {canNotify ? (
        <Surface
          title="Rate notifications sent"
          description="Pushes sent to customers when a scheme rate went live."
        >
          {notifyQuery.isLoading ? (
            <p className="p-4 text-sm text-muted-foreground">Loading…</p>
          ) : notifyQuery.isError ? (
            <QueryError error={notifyQuery.error} onRetry={notifyQuery.refetch} />
          ) : (
            <>
              <DataTable
                minWidth="640px"
                emptyTitle="No rate notifications yet"
                rows={notifyItems.map((row: Record<string, unknown>) => ({ ...row, id: String(row.id) }) as Record<string, unknown> & { id: string })}
                columns={[
                  { key: "title", header: "Message", render: (row) => <span className="font-medium">{String(row.title ?? "—")}</span> },
                  {
                    key: "rate",
                    header: "Rate",
                    render: (row) => (row.ratePerGramPaise != null ? money(Number(row.ratePerGramPaise) / 100) : "—"),
                  },
                  {
                    key: "when",
                    header: "Goes live",
                    render: (row) => formatEffective(String(row.schemeEffectiveDate ?? row.effectiveAt ?? "")),
                  },
                  { key: "status", header: "Status", render: (row) => <StatusBadge status={String(row.status ?? "UNKNOWN")} /> },
                  {
                    key: "delivered",
                    header: "Delivered",
                    render: (row) => {
                      const st = row.stats as { delivered?: number; failed?: number } | undefined;
                      const failed = Number(st?.failed ?? 0);
                      return (
                        <span className="tabular-nums">
                          {Number(st?.delivered ?? 0)}
                          {failed ? <span className="text-bad"> · {failed} failed</span> : null}
                        </span>
                      );
                    },
                  },
                ]}
              />
              <CursorPagination
                page={notifyPage}
                pageIndex={notifyPager.pageIndex}
                rowCount={notifyItems.length}
                onNext={() => notifyPager.goNext(notifyPage.nextCursor ?? null)}
                onPrevious={notifyPager.goPrevious}
                canPrevious={notifyPager.canPrevious}
              />
            </>
          )}
        </Surface>
      ) : null}
      <RatesWorkspaceHub />
    </>
  );
}
