"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, Coins, History, Scale, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/src/components/common/page-parts";
import { useActingBranchId } from "@/src/hooks/use-acting-branch-id";
import { useSavingsSchemesEnabled } from "@/src/lib/savings-schemes-enabled";
import { useEcommerceWorkspaceNavVisible } from "@/src/features/ecommerce/ecommerce-admin-shared";
import { useDigitalMetalsWorkspaceNavVisible } from "@/src/features/digital-metals/digital-metals-admin-shared";
import { formatAssetLabel } from "@/src/lib/digital-metals-asset-ui";
import { formatDateTime, formatIsoDate } from "@/src/lib/format";
import { hasPermission } from "@/src/lib/permissions";
import { useAppSelector } from "@/src/store/hooks";
import {
  useGetDigitalMetalsRatesCurrentQuery,
  useGetEcommerceGoldRatesCurrentQuery,
  useGetGoldRateCurrentQuery,
  useGetGoldRatesQuery,
} from "@/src/store/api/admin-api";

type Status = "fresh" | "stale" | "missing";

const STATUS: Record<Status, { label: string; className: string; dot: string }> = {
  fresh: { label: "Up to date", className: "bg-good-soft text-good", dot: "bg-good" },
  stale: { label: "Not updated today", className: "bg-warn-soft text-warn", dot: "bg-warn" },
  missing: { label: "Not set", className: "bg-bad-soft text-bad", dot: "bg-bad" },
};

const inr = (rupees: number) =>
  `₹${rupees.toLocaleString("en-IN", { minimumFractionDigits: rupees % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

function when(value?: string | null) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatIsoDate(value);
  return Number.isFinite(Date.parse(value)) ? formatDateTime(value) : value;
}

function isToday(value?: string | null) {
  if (!value) return false;
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return false;
  const ist = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return ist(new Date(t)) === ist(new Date());
}

function RateCard({
  icon: Icon,
  title,
  usedFor,
  status,
  loading,
  children,
  meta,
  publishHref,
  publishLabel,
  openHref,
  tour,
}: {
  icon: LucideIcon;
  title: string;
  usedFor: string;
  status: Status;
  loading: boolean;
  children: ReactNode;
  meta?: string | null;
  publishHref: string;
  publishLabel: string;
  openHref: string;
  tour: string;
}) {
  const s = STATUS[status];
  return (
    <section
      data-tour={tour}
      aria-label={title}
      className="flex flex-col rounded-xl border border-line bg-white shadow-[0_1px_2px_rgb(67_15_25/4%)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line-soft px-5 py-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[1rem] font-semibold text-ink">
            <Icon className="size-4 shrink-0 text-wine" aria-hidden />
            {title}
          </h2>
          <p className="mt-0.5 text-[0.82rem] leading-snug text-ink-muted">{usedFor}</p>
        </div>
        {loading ? null : (
          <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.72rem] font-semibold", s.className)}>
            <span aria-hidden className={cn("size-1.5 rounded-full", s.dot)} />
            {s.label}
          </span>
        )}
      </div>
      <div className="flex-1 px-5 py-4">
        {loading ? (
          <div className="space-y-2">
            <div className="h-7 w-40 animate-pulse rounded bg-surface-soft" />
            <div className="h-4 w-56 animate-pulse rounded bg-surface-soft" />
          </div>
        ) : (
          children
        )}
        {meta && !loading ? <p className="mt-3 text-[0.78rem] text-ink-muted">{meta}</p> : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-5 py-3">
        <Link href={openHref} className="inline-flex items-center gap-1 text-[0.82rem] font-semibold text-wine hover:underline">
          <History className="size-3.5" aria-hidden /> History & notifications
        </Link>
        <Button asChild size="sm" className="rounded-lg">
          <Link href={publishHref}>
            {publishLabel} <ArrowRight className="size-3.5" />
          </Link>
        </Button>
      </div>
    </section>
  );
}

function SchemeCard() {
  const branchId = useActingBranchId();
  const current = useGetGoldRateCurrentQuery(branchId ? { branchId } : undefined);
  const latest = useGetGoldRatesQuery({ branchId, limit: 1 });
  const rate = Number(current.data?.ratePerGram ?? 0);
  const entry = latest.data?.history?.[0] as { enteredBy?: string; branch?: string; effectiveAt?: string } | undefined;
  const status: Status = rate <= 0 ? "missing" : current.data?.isSetForToday ? "fresh" : "stale";
  const at = when(current.data?.effectiveAt ?? entry?.effectiveAt);
  return (
    <RateCard
      tour="rates-card-scheme"
      icon={Scale}
      title="Scheme rate"
      usedFor="Gold-weight scheme payments, scheme value and closures"
      status={status}
      loading={current.isLoading}
      meta={at ? `Set ${at}${entry?.enteredBy ? ` by ${entry.enteredBy}` : ""}` : null}
      publishHref="/gold-rates?publish=1"
      publishLabel={status === "fresh" ? "Change rate" : "Set today's rate"}
      openHref="/gold-rates"
    >
      <p className="text-[1.75rem] font-bold tabular-nums leading-tight text-ink">
        {rate > 0 ? inr(rate) : "—"}
        <span className="ml-1 text-sm font-medium text-ink-muted">/g · 22K</span>
      </p>
      <p className="mt-1 text-[0.82rem] text-ink-muted">{entry?.branch ?? "All branches"}</p>
    </RateCard>
  );
}

function StoreCard() {
  const current = useGetEcommerceGoldRatesCurrentQuery();
  const rows = (current.data?.rates ?? []) as Array<{
    purity?: string;
    ratePerGram?: { amountDisplay?: string } | null;
    effectiveAt?: string | null;
  }>;
  const set = rows.filter((r) => r.ratePerGram?.amountDisplay);
  const newest = set
    .map((r) => r.effectiveAt ?? "")
    .sort()
    .pop();
  const status: Status = !rows.length || set.length < rows.length ? (set.length ? "stale" : "missing") : isToday(newest) ? "fresh" : "stale";
  return (
    <RateCard
      tour="rates-card-store"
      icon={Store}
      title="Online store rate"
      usedFor="Product prices in the store and advance bookings"
      status={status}
      loading={current.isLoading}
      meta={
        rows.length && set.length < rows.length
          ? `${rows.length - set.length} purity without a rate. Those products show "price unavailable".`
          : newest
            ? `Last published ${when(newest)}`
            : null
      }
      publishHref="/ecommerce/gold-rates?publish=1"
      publishLabel="Publish rate"
      openHref="/ecommerce/gold-rates"
    >
      {rows.length ? (
        <dl className="grid grid-cols-3 gap-2">
          {rows.map((r) => (
            <div key={String(r.purity)} className="rounded-lg bg-surface-soft px-3 py-2">
              <dt className="text-[0.72rem] font-semibold text-ink-muted">{r.purity}</dt>
              <dd className={cn("mt-0.5 truncate text-[1rem] font-bold tabular-nums", r.ratePerGram?.amountDisplay ? "text-ink" : "text-ink-faint")}>
                {r.ratePerGram?.amountDisplay ?? "Not set"}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-[0.9rem] text-ink-muted">No purities priced yet. Publish a rate for each purity you sell.</p>
      )}
    </RateCard>
  );
}

function useDigitalAsset({ metal, finenessPpm }: { metal: "GOLD" | "SILVER"; finenessPpm: number }) {
  const q = useGetDigitalMetalsRatesCurrentQuery({ metal, finenessPpm });
  const data = q.data as
    | { rate?: { customerBuyRatePerGramPaise?: number; customerSellRatePerGramPaise?: number; effectiveAt?: string; publishedByName?: string }; stale?: boolean }
    | undefined;
  return { q, data, label: formatAssetLabel(metal, finenessPpm) };
}

function DigitalCard() {
  const gold = useDigitalAsset({ metal: "GOLD", finenessPpm: 999_000 });
  const silver = useDigitalAsset({ metal: "SILVER", finenessPpm: 999_000 });
  const assets = [gold, silver].filter((a) => a.q.isLoading || a.data?.rate);
  const anyMissing = !gold.data?.rate;
  const anyStale = assets.some((a) => a.data?.stale);
  const status: Status = anyMissing ? "missing" : anyStale ? "stale" : "fresh";
  const g = gold.data?.rate;
  return (
    <RateCard
      tour="rates-card-digital"
      icon={Coins}
      title="Digital gold & silver"
      usedFor="What customers pay to buy, and get when they sell back"
      status={status}
      loading={gold.q.isLoading}
      meta={g?.effectiveAt ? `Published ${when(g.effectiveAt)}${g.publishedByName ? ` by ${g.publishedByName}` : ""}` : null}
      publishHref="/digital-metals/rates#publish"
      publishLabel="Publish rate"
      openHref="/digital-metals/rates"
    >
      {assets.length ? (
        <div className="space-y-2">
          {assets.map((a) => (
            <div key={a.label} className="grid grid-cols-[5.5rem_1fr_1fr] items-baseline gap-2">
              <span className="text-[0.8rem] font-semibold text-ink-muted">{a.label}</span>
              <span className="tabular-nums">
                <span className="block text-[0.7rem] text-ink-muted">Buy</span>
                <span className="text-[1rem] font-bold text-ink">
                  {a.data?.rate?.customerBuyRatePerGramPaise != null ? inr(a.data.rate.customerBuyRatePerGramPaise / 100) : "—"}
                </span>
              </span>
              <span className="tabular-nums">
                <span className="block text-[0.7rem] text-ink-muted">Sell</span>
                <span className="text-[1rem] font-semibold text-ink">
                  {a.data?.rate?.customerSellRatePerGramPaise != null ? inr(a.data.rate.customerSellRatePerGramPaise / 100) : "—"}
                </span>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[0.9rem] text-ink-muted">No rate published yet. Customers can&apos;t trade until you publish one.</p>
      )}
    </RateCard>
  );
}

/** One home for all three rates. Each rate stays separate and is published on its own page. */
export function TodaysRatesPage() {
  const { schemesEnabled } = useSavingsSchemesEnabled();
  const store = useEcommerceWorkspaceNavVisible();
  const digital = useDigitalMetalsWorkspaceNavVisible();
  const user = useAppSelector((s) => s.session.session?.user);
  const can = (...perms: string[]) => perms.some((p) => hasPermission(user, p));
  const cards = [
    schemesEnabled && can("gold-rate.read", "gold-rate.write") ? <SchemeCard key="scheme" /> : null,
    store.showEcommerceNav && can("ecommerce.read") ? <StoreCard key="store" /> : null,
    digital.showDigitalMetalsNav && can("digital-metals.read") ? <DigitalCard key="digital" /> : null,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Money"
        title="Today's rates"
        description="Each product has its own rate. The scheme rate never prices the store, and the store rate never prices digital gold. Update the ones that changed today."
      />
      <div className={cn("grid items-stretch gap-4", cards.length >= 3 ? "lg:grid-cols-3" : cards.length === 2 ? "md:grid-cols-2" : "max-w-xl")}>
        {cards}
      </div>
      <p className="text-[0.82rem] text-ink-muted">
        A published rate can&apos;t be edited. If you make a mistake, publish a new one. Orders, payments and quotes already made keep the rate they used.
      </p>
    </div>
  );
}
