"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { Coins, Scale, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEcommerceWorkspaceNavVisible } from "@/src/features/ecommerce/ecommerce-admin-shared";
import { useDigitalMetalsWorkspaceNavVisible } from "@/src/features/digital-metals/digital-metals-admin-shared";
import { useActingBranchId } from "@/src/hooks/use-acting-branch-id";
import {
  useGetDigitalMetalsRatesCurrentQuery,
  useGetEcommerceGoldRatesCurrentQuery,
  useGetGoldRateCurrentQuery,
} from "@/src/store/api/admin-api";

type RateDomainKey = "scheme" | "store" | "digital";

type RateDomainLink = {
  key: RateDomainKey;
  href: string;
  label: string;
  detail: string;
  tag: string;
  icon: LucideIcon;
};

const RATE_DOMAINS: RateDomainLink[] = [
  {
    key: "scheme",
    href: "/gold-rates",
    label: "Scheme rate",
    detail: "22K rate for gold-weight instalments and scheme values",
    tag: "Schemes",
    icon: Scale,
  },
  {
    key: "store",
    href: "/ecommerce/gold-rates",
    label: "Online store rates",
    detail: "Price per gram for each purity you sell",
    tag: "Online store",
    icon: Store,
  },
  {
    key: "digital",
    href: "/digital-metals/rates",
    label: "Digital gold & silver",
    detail: "What customers buy and sell at",
    tag: "Digital gold",
    icon: Coins,
  },
];

export function buildRatesWorkspaceLinks(input: {
  showEcommerce: boolean;
  showDigitalMetals: boolean;
}): RateDomainLink[] {
  const items = [RATE_DOMAINS[0]];
  if (input.showEcommerce) items.push(RATE_DOMAINS[1]);
  if (input.showDigitalMetals) items.push(RATE_DOMAINS[2]);
  return items;
}

function isRateDomainActive(pathname: string, href: string) {
  if (href === "/gold-rates") return pathname === "/gold-rates";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const inr = (rupees: number) =>
  `₹${rupees.toLocaleString("en-IN", { minimumFractionDigits: rupees % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

type Tone = "good" | "warn" | "muted";
type Snapshot = { value: string; note: string; tone: Tone; loading: boolean };

function useRateSnapshots(showStore: boolean, showDigital: boolean): Record<RateDomainKey, Snapshot> {
  const branchId = useActingBranchId();
  const scheme = useGetGoldRateCurrentQuery(branchId ? { branchId } : undefined);
  const store = useGetEcommerceGoldRatesCurrentQuery(undefined, { skip: !showStore });
  const digital = useGetDigitalMetalsRatesCurrentQuery(
    { metal: "GOLD", finenessPpm: 999_000 },
    { skip: !showDigital },
  );

  const schemeRate = Number(scheme.data?.ratePerGram ?? 0);
  const schemeSnap: Snapshot = {
    loading: scheme.isLoading,
    value: schemeRate > 0 ? `${inr(schemeRate)}/g` : "Not set",
    note: schemeRate <= 0 ? "Set today's rate" : scheme.data?.isSetForToday ? "Set for today" : "Not updated today",
    tone: schemeRate <= 0 ? "warn" : scheme.data?.isSetForToday ? "good" : "warn",
  };

  const storeRows = (store.data?.rates ?? []) as Array<{
    purity?: string;
    ratePerGram?: { amountDisplay?: string } | null;
  }>;
  const setRows = storeRows.filter((r) => r.ratePerGram?.amountDisplay);
  const lead = setRows.find((r) => r.purity === "22K") ?? setRows[0];
  const storeSnap: Snapshot = {
    loading: store.isLoading,
    value: lead ? `${lead.purity} ${lead.ratePerGram?.amountDisplay}/g` : "Not set",
    note: storeRows.length
      ? `${setRows.length} of ${storeRows.length} purities priced`
      : "Publish a rate for each purity",
    tone: storeRows.length && setRows.length === storeRows.length ? "good" : "warn",
  };

  const dRate = (digital.data as { rate?: { customerBuyRatePerGramPaise?: number; customerSellRatePerGramPaise?: number }; stale?: boolean } | undefined);
  const buy = dRate?.rate?.customerBuyRatePerGramPaise;
  const sell = dRate?.rate?.customerSellRatePerGramPaise;
  const digitalSnap: Snapshot = {
    loading: digital.isLoading,
    value: buy != null ? `Buy ${inr(buy / 100)}/g` : "Not published",
    note: buy == null ? "Publish buy and sell rates" : dRate?.stale ? "Stale, publish a fresh rate" : sell != null ? `Sell ${inr(sell / 100)}/g` : "Live",
    tone: buy == null || dRate?.stale ? "warn" : "good",
  };

  return { scheme: schemeSnap, store: storeSnap, digital: digitalSnap };
}

const TONE_DOT: Record<Tone, string> = {
  good: "bg-good",
  warn: "bg-warn",
  muted: "bg-ink-faint",
};

/**
 * Rates are kept separate per product (scheme, online store, digital gold).
 * This strip shows today's rate for each one and links to where it is set.
 */
export function RatesWorkspaceHub({ className }: { className?: string }) {
  const pathname = usePathname();
  const ecommerce = useEcommerceWorkspaceNavVisible();
  const digital = useDigitalMetalsWorkspaceNavVisible();

  const items = buildRatesWorkspaceLinks({
    showEcommerce: ecommerce.showEcommerceNav,
    showDigitalMetals: digital.showDigitalMetalsNav,
  });
  const snaps = useRateSnapshots(ecommerce.showEcommerceNav, digital.showDigitalMetalsNav);

  if (items.length <= 1) return null;
  const onRatesPage = items.some((row) => isRateDomainActive(pathname, row.href));
  // On a rates page that page already shows its own rate, so list the others.
  const shown = onRatesPage ? items.filter((row) => !isRateDomainActive(pathname, row.href)) : items;

  return (
    <nav
      aria-label="Today's rates"
      data-testid="rates-workspace-hub"
      data-tour="rates-switcher"
      className={cn("space-y-2", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[0.95rem] font-semibold text-ink">{onRatesPage ? "Other rates" : "Today's rates"}</h2>
        <p className="text-[0.8rem] text-ink-muted">Each product has its own rate. Open one to update it.</p>
      </div>
      <div
        className={cn(
          "grid gap-3",
          shown.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2",
        )}
      >
        {shown.map((row) => {
          const Icon = row.icon;
          const active = isRateDomainActive(pathname, row.href);
          const snap = snaps[row.key];
          const body = (
            <>
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-[0.82rem] font-medium text-ink-muted">
                  <Icon className="size-4 shrink-0 text-wine" aria-hidden />
                  <span className="truncate">{row.label}</span>
                </span>
                {active ? (
                  <span className="shrink-0 rounded-full bg-wine-soft px-2 py-0.5 text-[0.7rem] font-semibold text-wine">
                    This page
                  </span>
                ) : (
                  <span className="shrink-0 text-[0.75rem] font-semibold text-wine opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    Open
                  </span>
                )}
              </span>
              <span className="mt-2 block truncate text-[1.15rem] font-bold tabular-nums text-ink">
                {snap.loading ? <span className="inline-block h-5 w-28 animate-pulse rounded bg-surface-soft align-middle" /> : snap.value}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-[0.78rem] text-ink-muted">
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[snap.loading ? "muted" : snap.tone])} />
                <span className="truncate">{snap.loading ? "Loading…" : snap.note}</span>
              </span>
            </>
          );

          if (active) {
            return (
              <div
                key={row.href}
                aria-current="page"
                className="rounded-xl border border-wine/30 bg-white p-4 shadow-[inset_0_-2px_0_0_var(--wine)]"
              >
                {body}
              </div>
            );
          }

          return (
            <Link
              key={row.href}
              href={row.href}
              title={row.detail}
              className="group rounded-xl border border-line bg-white p-4 transition-colors hover:border-wine/30 hover:bg-[#fffcfa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wine/30"
            >
              {body}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
