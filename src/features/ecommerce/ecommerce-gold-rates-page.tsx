"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Scale } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ActionDialog } from "@/src/components/common/action-dialog";
import { FieldLabel, PageHeader, Surface } from "@/src/components/common/page-parts";
import { EmptyState, PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { Notice } from "@/src/components/admin-ui/detail-parts";
import { TrendChart } from "@/src/components/admin-ui/trend-chart";
import { toastApiError } from "@/src/lib/api-error";
import {
  useGetEcommerceGoldRatesCurrentQuery,
  useGetEcommerceGoldRatesHistoryQuery,
  useSetEcommerceGoldRateMutation,
} from "@/src/store/api/admin-api";
import { useEcommerceCatalogWrite } from "@/src/features/ecommerce/ecommerce-admin-shared";
import { EcommerceStoreSettingsTabs } from "@/src/features/ecommerce/ecommerce-settings-ui";
import { Switch } from "@/components/ui/switch";
import { useAppSelector } from "@/src/store/hooks";
import { hasPermission } from "@/src/lib/permissions";
import {
  DATETIME_LOCAL_TIMEZONE_LABEL,
  datetimeLocalValueToUtcIso,
  utcIsoToDatetimeLocalValue,
} from "@/src/lib/datetime-local";
import { ecommerceGoldRateNotificationPreview } from "@/src/lib/gold-rate-notification-ui";
import { RatesWorkspaceHub } from "@/src/components/dashboard/rates-workspace-hub";
import { rupeesInputToPaiseExact } from "@/src/lib/exact-money";
import { MoneyInput } from "@/src/components/common/amount-inputs";
import { AutoRateCard } from "@/src/features/rates/auto-rate-card";
import { RateSourceBadge } from "@/src/features/rates/rate-source-badge";

export function EcommerceGoldRatesPage() {
  const search = useSearchParams();
  const [metal, setMetal] = useState<"GOLD" | "SILVER">(search?.get("metal") === "silver" ? "SILVER" : "GOLD");
  return (
    <>
      <div className="mb-4 flex gap-2" role="group" aria-label="Store rate metal">
        {(["GOLD", "SILVER"] as const).map((option) => (
          <Button key={option} variant={metal === option ? "default" : "outline"}
            aria-pressed={metal === option} onClick={() => setMetal(option)}>
            {option === "GOLD" ? "Gold" : "Silver"}
          </Button>
        ))}
      </div>
      <StoreRatesPanel key={metal} metal={metal} />
    </>
  );
}

function StoreRatesPanel({ metal }: { metal: "GOLD" | "SILVER" }) {
  const silver = metal === "SILVER";
  const label = silver ? "Silver" : "Gold";
  const current = useGetEcommerceGoldRatesCurrentQuery(silver ? "SILVER" : undefined, { pollingInterval: 60_000 });
  const history = useGetEcommerceGoldRatesHistoryQuery({ limit: 20, ...(silver ? { metal } : {}) });
  const [setRate] = useSetEcommerceGoldRateMutation();
  const { entitled, disabledMessage } = useEcommerceCatalogWrite();
  const [open, setOpen] = useState(false);
  const [effectiveMode, setEffectiveMode] = useState<"NOW" | "SCHEDULED">("NOW");
  const [purity, setPurity] = useState(silver ? "999" : "22K");
  const [rateRupee, setRateRupee] = useState("");
  const [effectiveAt, setEffectiveAt] = useState(() =>
    utcIsoToDatetimeLocalValue(new Date().toISOString()),
  );
  const [notifyCustomers, setNotifyCustomers] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const user = useAppSelector((s) => s.session.session?.user);
  const canNotify = hasPermission(user, "message.send");

  const notifyPreview = useMemo(() => {
    if (!notifyCustomers || !canNotify) return null;
    const rupees = Number(rateRupee);
    if (!Number.isFinite(rupees) || rupees <= 0) return null;
    const iso =
      effectiveMode === "NOW" ? new Date().toISOString() : datetimeLocalValueToUtcIso(effectiveAt);
    const scheduled = effectiveMode === "SCHEDULED" && iso
      ? new Date(iso).getTime() > Date.now() + 60_000
      : false;
    if (silver) return {
      purpose: "Silver rate notification",
      scheduleNote: scheduled ? "Sends when the rate takes effect." : "Sends after publication.",
      title: `${purity} shop silver rate updated`,
      body: `Shop silver rate: ${rupees.toLocaleString("en-IN", { style: "currency", currency: "INR" })}/g for ${purity} silver. Making charges and applicable taxes are calculated separately.`,
    };
    return ecommerceGoldRateNotificationPreview({
      purity,
      ratePerGramRupee: rupees,
      effectiveAtLocal: iso ?? effectiveAt,
      timezoneLabel: DATETIME_LOCAL_TIMEZONE_LABEL,
      scheduled,
    });
  }, [notifyCustomers, canNotify, rateRupee, purity, effectiveAt, effectiveMode, silver]);

  // "Publish rate" on the Today's rates page links here with ?publish=1 (or ?publish=22K).
  const searchParams = useSearchParams();
  const autoOpened = useRef(false);
  useEffect(() => {
    const want = searchParams?.get("publish");
    if (autoOpened.current || !want || current.isLoading) return;
    autoOpened.current = true;
    if ((silver ? /^(925|999)$/ : /^\d{2}K$/).test(want)) setPurity(want);
    setEffectiveMode("NOW");
    setOpen(true);
  }, [searchParams, current.isLoading, silver]);

  if (current.isLoading || history.isLoading) return <PageSkeleton cards={3} />;
  if (current.isError || history.isError) {
    return (
      <QueryError
        error={current.error ?? history.error}
        onRetry={() => {
          current.refetch();
          history.refetch();
        }}
      />
    );
  }

  async function submitRate() {
    if (!entitled || submitting) {
      if (!entitled) toast.error(disabledMessage ?? "Not entitled");
      return;
    }
    const ratePaise = rupeesInputToPaiseExact(rateRupee);
    if (ratePaise == null || ratePaise <= 0) {
      toast.error("Enter a valid rate per gram in rupees (at most 2 decimal places).");
      return;
    }
    if (effectiveMode === "SCHEDULED") {
      const effectiveIso = datetimeLocalValueToUtcIso(effectiveAt);
      if (!effectiveIso) {
        toast.error("Enter a valid effective date and time.");
        return;
      }
    }
    setSubmitting(true);
    try {
      const result = await setRate({
        metal,
        purity,
        ratePerGramPaise: ratePaise,
        ...(effectiveMode === "NOW"
          ? { effectiveTiming: "NOW" as const }
          : {
              effectiveTiming: "SCHEDULED" as const,
              effectiveAt: datetimeLocalValueToUtcIso(effectiveAt)!,
            }),
        ...(notifyCustomers && canNotify ? { notification: { enabled: true } } : {}),
      }).unwrap();
      toast.success(`${label} rate published`);
      const promo = result.notification as Record<string, unknown> | undefined;
      if (promo?.enqueued || promo?.queued) {
        toast.success("Customer notification queued");
      } else if (promo?.intentPersisted && promo?.enqueueError) {
        toast.message("Notification saved — delivery pending");
      } else if (promo?.scheduled) {
        toast.message("Notification scheduled for effective time");
      } else if (promo?.skipped && promo?.reason) {
        toast.message("Notification skipped", { description: String(promo.reason) });
      }
      setOpen(false);
      setNotifyCustomers(false);
      current.refetch();
      history.refetch();
    } catch (err) {
      toastApiError(err);
      throw err;
    } finally {
      setSubmitting(false);
    }
  }

  const rateRows = current.data?.rates ?? [];
  const currentForPurity = rateRows.find((r) => String(r.purity) === purity)?.ratePerGram?.amountDisplay ?? null;

  const historyItems = (history.data?.items ?? []) as Record<string, any>[];
  const purities = Array.from(new Set(historyItems.map((r) => String(r.purity)))).sort();
  const chartPurity = purities.includes("22K") ? "22K" : purities[0];
  const chartPoints = historyItems
    .filter((r) => String(r.purity) === chartPurity && r.ratePerGramPaise != null)
    .slice()
    .sort((a, b) => String(a.effectiveAt ?? "").localeCompare(String(b.effectiveAt ?? "")))
    .map((r) => ({
      label: r.effectiveAt ? new Date(r.effectiveAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
      value: Number(r.ratePerGramPaise),
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Online store · Rates"
        title="Online store rates"
        description="Your shop's price per gram for each purity. Products reprice when their rate becomes effective. Schemes and digital metals have separate rates."
        actions={
          <Button
            type="button"
            className="rounded-xl"
            disabled={!entitled}
            onClick={() => {
              setEffectiveMode("NOW");
              setNotifyCustomers(false);
              setOpen(true);
            }}
          >
            <Plus /> Publish rate
          </Button>
        }
      />
      <EcommerceStoreSettingsTabs />
      {!entitled ? <Notice tone="amber">{disabledMessage}</Notice> : null}
      {entitled && !silver ? <AutoRateCard section="ecommerce" /> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        {rateRows.map((row) => {
          const set = Boolean(row.ratePerGram?.amountDisplay);
          return (
            <button
              key={row.purity}
              type="button"
              disabled={!entitled}
              onClick={() => {
                setPurity(String(row.purity));
                setEffectiveMode("NOW");
                setNotifyCustomers(false);
                setOpen(true);
              }}
              className="group relative overflow-hidden rounded-[1.15rem] border border-[#ead9b8] bg-gradient-to-br from-[#fffaf0] via-[#fbf0d9] to-[#f3e0b6] p-5 text-left transition-shadow hover:shadow-[0_14px_30px_-20px_rgba(154,98,0,0.6)] disabled:cursor-default"
            >
              <span aria-hidden className="absolute -right-8 -top-8 size-28 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.75),transparent_70%)]" />
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-sm font-extrabold text-[#7a4f0e] shadow-sm">{row.purity}</span>
                {row.sourceKind === "AKGSMA_AUTO" || row.sourceKind === "NEBULA_AUTO" ? (
                  <RateSourceBadge kind={row.sourceKind} />
                ) : (
                  <span className="text-xs font-semibold text-[var(--gold)] opacity-0 transition-opacity group-hover:opacity-100">Update</span>
                )}
              </div>
              <p className="mt-4 text-[0.8rem] font-medium text-[#8a6a3a]">Per gram</p>
              <p className={`text-[1.9rem] font-extrabold tabular-nums tracking-tight ${set ? "text-[#3d2508]" : "text-[#b59a6e]"}`}>
                {row.ratePerGram?.amountDisplay ?? "Not set"}
              </p>
              <p className="mt-1 text-xs text-[#8a6a3a]">
                {row.effectiveAt
                  ? `Since ${new Date(row.effectiveAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`
                  : "Products in this purity show “price unavailable”"}
              </p>
            </button>
          );
        })}
        {rateRows.length === 0 ? (
          <div className="col-span-full rounded-[1.15rem] border border-[#e8dcd7] bg-white">
            <EmptyState icon={Scale} title="No rates yet" detail="Publish a rate for each purity you sell." />
          </div>
        ) : null}
      </div>
      <p className="text-sm text-ink-muted">
        Each purity needs its own rate. Products in a purity with no rate show &ldquo;price unavailable&rdquo;. The shop never borrows another
        purity&apos;s rate or your scheme rate.
      </p>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Surface title={chartPurity ? `${chartPurity} rate trend` : "Rate trend"} description="Every published rate, newest on the right">
          <div className="px-5 pb-4 pt-3">
            {chartPoints.length > 1 ? (
              <TrendChart ariaLabel={`Store ${label.toLowerCase()} rate history`} points={chartPoints} format={(v) => `₹${(v / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}/g`} height={200} />
            ) : (
              <p className="py-10 text-center text-sm text-[#7a6d70]">Publish a few rates to see the trend.</p>
            )}
          </div>
        </Surface>
        <Surface title="Rate history" description="Latest published rates across all purities">
          <ul className="max-h-[22rem] divide-y divide-[#f3eae7] overflow-y-auto text-sm">
            {historyItems.slice(0, 30).map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <span className="flex items-center gap-2">
                  <span className="inline-flex rounded-md bg-[#fbf1dc] px-2 py-0.5 text-xs font-bold text-[#7a4f0e]">{row.purity}</span>
                  <span className="font-semibold tabular-nums text-[#28161a]">{row.ratePerGram?.amountDisplay ?? row.ratePerGram ?? "—"}</span>
                </span>
                <span className="flex items-center gap-2 text-xs text-[#857a7d]">
                  <RateSourceBadge kind={row.sourceKind} />
                  {row.effectiveAt ? new Date(row.effectiveAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—"}
                </span>
              </li>
            ))}
            {historyItems.length === 0 ? <li className="px-5 py-8 text-center text-[#7a6d70]">No history yet.</li> : null}
          </ul>
        </Surface>
      </div>
      <RatesWorkspaceHub />
      <ActionDialog
        open={open}
        onOpenChange={setOpen}
        title={`Publish ${purity} ${label.toLowerCase()} rate`}
        description="Products in this purity are re-priced when the rate goes live. Orders already placed keep their price."
        actionLabel="Publish rate"
        submitDisabled={!entitled || submitting}
        onSubmit={submitRate}
      >
        <div className="grid gap-4">
          <div>
            <FieldLabel>Purity</FieldLabel>
            <Select value={purity} onValueChange={setPurity}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(silver ? ["925", "999"] : ["18K", "22K", "24K"]).map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <FieldLabel>Rate per gram</FieldLabel>
            <MoneyInput
              value={rateRupee}
              onValueChange={setRateRupee}
              className="h-12 text-lg font-semibold"
              placeholder="7,136.00"
            />
            {currentForPurity ? (
              <p className="mt-1 text-xs text-ink-muted">Current {purity} rate {currentForPurity}</p>
            ) : null}
          </div>
          <div>
            <FieldLabel>Goes live</FieldLabel>
            <Select
              value={effectiveMode}
              onValueChange={(v) => setEffectiveMode(v as "NOW" | "SCHEDULED")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NOW">Now, when I press Publish</SelectItem>
                <SelectItem value="SCHEDULED">At a later time</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {effectiveMode === "SCHEDULED" ? (
            <div>
              <FieldLabel>Date and time</FieldLabel>
              <Input
                type="datetime-local"
                value={effectiveAt}
                onChange={(e) => setEffectiveAt(e.target.value)}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                India time. A time in the past won&apos;t send a notification.
              </p>
            </div>
          ) : null}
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
    </div>
  );
}