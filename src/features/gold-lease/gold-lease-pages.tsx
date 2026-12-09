"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarClock, Coins, HandCoins, Lock, Scale, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader, StatCard, Surface } from "@/src/components/common/page-parts";
import { EmptyState, PageSkeleton, QueryError } from "@/src/components/common/query-state";
import {
  AdminTable,
  IdChip,
  ListPanel,
  LoadMoreFooter,
  type AdminColumn,
} from "@/src/components/admin-ui/admin-table";
import { FilterBar, QuickViews } from "@/src/components/admin-ui/filter-bar";
import { Fact, FactGrid, Notice } from "@/src/components/admin-ui/detail-parts";
import { useLoadMoreList } from "@/src/hooks/use-load-more-list";
import { newIdempotencyKey } from "@/src/lib/idempotency";
import { parseApiError } from "@/src/lib/api-error";
import { istBusinessDateToday } from "@/src/lib/ist-business-date";
import {
  formatLeaseDate,
  formatLeaseGrams,
  formatLeasePeriod,
  gramsInputToUg,
  leaseLineKindLabel,
  ugToGramsInput,
  type GoldLeaseLine,
  type GoldLeaseReturnDueRow,
  type GoldLeaseSettings,
  type GoldLeaseSummary,
} from "@/src/lib/gold-lease";
import {
  useGetGoldLeaseQuery,
  useGetGoldLeaseSettingsQuery,
  useListGoldLeaseReturnsDueQuery,
  useListGoldLeasesQuery,
  usePatchGoldLeaseSettingsMutation,
} from "@/src/store/api/admin-api";
import { DmCustomerCell } from "@/src/features/digital-metals/digital-metals-admin-ui";
import { GOLD_LEASE_SECTION, useGoldLeaseAccess } from "./gold-lease-access";
import { CloseLeaseDialog, CreditLeaseReturnDialog } from "./gold-lease-dialogs";
import { LeaseScheduleTable, LeaseStatusBadge } from "./gold-lease-ui";

function GoldLeaseGate({ title, children }: { title: string; children: React.ReactNode }) {
  const access = useGoldLeaseAccess();
  if (access.loading) return <PageSkeleton cards={4} />;
  if (!access.visible) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow={GOLD_LEASE_SECTION} title={title} />
        <div className="rounded-[1.15rem] border border-[#e8dcd7] bg-white">
          <EmptyState
            icon={Lock}
            title="Gold Lease isn't available"
            detail={
              access.canRead
                ? "Gold Lease is a custom module. Ask the platform team to switch it on for your jewellery."
                : "You don't have permission to view gold leases."
            }
          />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

const STATUS_VIEWS = [
  { value: "ACTIVE", label: "Active" },
  { value: "MATURED", label: "Matured" },
  { value: "CLOSED_EARLY", label: "Closed early" },
  { value: "ALL", label: "All" },
];

const leaseRowId = (r: GoldLeaseSummary) => r.id;

/* ─────────────────────────── Overview + list ─────────────────────────── */

export function GoldLeaseOverviewPage() {
  return (
    <GoldLeaseGate title="Gold lease">
      <GoldLeaseOverviewInner />
    </GoldLeaseGate>
  );
}

function GoldLeaseOverviewInner() {
  const access = useGoldLeaseAccess();
  const [status, setStatus] = useState("ACTIVE");
  const list = useLoadMoreList<GoldLeaseSummary>(`leases-${status}`, leaseRowId);
  const leases = useListGoldLeasesQuery({
    status: status === "ALL" ? undefined : status,
    cursor: list.cursor,
    limit: 25,
  });
  const rows = list.merge(leases.data?.items ?? []);
  const s = access.summary;

  const columns: AdminColumn<GoldLeaseSummary>[] = [
    {
      key: "customer",
      header: "Customer",
      primary: true,
      cell: (r) => <DmCustomerCell customer={r.customer ?? undefined} fallbackId={r.customerId} />,
      sortValue: (r) => r.customer?.name ?? r.customerId,
    },
    {
      key: "lease",
      header: "Lease",
      cell: (r) => (
        <div className="space-y-1">
          <IdChip>{r.leaseNumber}</IdChip>
          <p className="text-xs text-[#8b7d80]">{r.channel === "CUSTOMER_APP" ? "Started in app" : "Started at counter"}</p>
        </div>
      ),
      sortValue: (r) => r.leaseNumber,
    },
    {
      key: "gold",
      header: "Gold locked",
      align: "right",
      cell: (r) => (
        <div>
          <p className="font-bold tabular-nums">{r.quantityDisplay}</p>
          <p className="text-xs text-[#8b7d80]">{r.leaseValue.amountDisplay}</p>
        </div>
      ),
      sortValue: (r) => Number(r.quantityUg),
    },
    {
      key: "dates",
      header: "Term",
      cell: (r) => (
        <div className="text-sm">
          <p>{formatLeaseDate(r.startDate)} → {formatLeaseDate(r.maturityDate)}</p>
          <p className="text-xs text-[#8b7d80]">
            {r.status === "ACTIVE" ? `${r.daysToMaturity} days left` : `Ended ${formatLeaseDate(r.endedOn)}`}
          </p>
        </div>
      ),
      sortValue: (r) => r.maturityDate,
      hideOnMobile: true,
    },
    {
      key: "bonus",
      header: "Bonus credited",
      align: "right",
      cell: (r) => (
        <div>
          <p className="font-semibold tabular-nums">{r.bonusCredited.amountDisplay}</p>
          <p className="text-xs text-[#8b7d80]">{r.bonusCreditedDisplay}</p>
        </div>
      ),
      sortValue: (r) => r.bonusCredited.amountPaise,
      hideOnMobile: true,
    },
    {
      key: "next",
      header: "Next bonus",
      cell: (r) =>
        r.nextReturn ? (
          <div className="text-sm">
            <p className="font-medium">{r.nextReturn.amount.amountDisplay}</p>
            <p className={r.dueUnpaidCount ? "text-xs font-semibold text-amber-700" : "text-xs text-[#8b7d80]"}>
              {r.dueUnpaidCount ? `${r.dueUnpaidCount} due now` : formatLeaseDate(r.nextReturn.dueDate)}
            </p>
          </div>
        ) : (
          <span className="text-xs text-[#8b7d80]">All paid</span>
        ),
      hideOnMobile: true,
    },
    { key: "status", header: "Status", cell: (r) => <LeaseStatusBadge status={r.status} />, sortValue: (r) => r.status },
  ];

  return (
    <div className="space-y-6" data-testid="gold-lease-overview">
      <PageHeader
        eyebrow={GOLD_LEASE_SECTION}
        icon={Scale}
        title="Gold lease"
        description="Customers lock part of their digital gold for a fixed term and earn a monthly bonus in gold. Locked gold stays in their wallet but can't be sold or redeemed until it is released."
        actions={
          <Button asChild variant="outline">
            <Link href="/digital-metals/lease-returns">
              <HandCoins className="size-4" /> Lease returns due
            </Link>
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 xl:grid-cols-4">
        <StatCard icon={Scale} label="Active leases" value={String(s?.activeCount ?? 0)} detail={s ? `${s.activeValue.amountDisplay} lease value` : undefined} tone="wine" />
        <StatCard icon={Lock} label="Gold locked" value={formatLeaseGrams(s?.lockedUg ?? 0)} detail="Across active leases" tone="gold" />
        <StatCard
          icon={HandCoins}
          label="Bonuses due now"
          value={String(s?.dueCount ?? 0)}
          detail={s ? s.dueAmount.amountDisplay : undefined}
          tone={s?.dueCount ? "red" : "green"}
          href="/digital-metals/lease-returns"
        />
        <StatCard icon={CalendarClock} label="Maturing in 30 days" value={String(s?.maturingIn30Days ?? 0)} detail="Gold is released automatically" tone="blue" />
      </div>

      <ListPanel
        toolbar={
          <FilterBar
            quickViews={<QuickViews value={status} onChange={setStatus} options={STATUS_VIEWS} ariaLabel="Lease status" />}
          />
        }
      >
        {leases.isError ? (
          <QueryError error={leases.error} onRetry={() => leases.refetch()} />
        ) : (
          <AdminTable
            columns={columns}
            rows={rows}
            getRowId={leaseRowId}
            rowHref={(r) => `/digital-metals/leases/${r.id}`}
            loading={leases.isLoading}
            caption="Gold leases"
            empty={
              <EmptyState
                icon={Scale}
                title="No leases here"
                detail="Start a lease from a customer's Digital Gold tab, or customers can start one in the app."
              />
            }
            footer={
              <LoadMoreFooter
                shown={rows.length}
                hasMore={leases.data?.meta?.hasMore}
                loading={leases.isFetching}
                noun="leases"
                onLoadMore={() => list.loadMore(rows, leases.data?.meta?.nextCursor)}
              />
            }
          />
        )}
      </ListPanel>

      {access.canRead ? <GoldLeaseSettingsCard canEdit={access.canEditSettings} /> : null}
    </div>
  );
}

/* ─────────────────────────── Settings ─────────────────────────── */

function GoldLeaseSettingsCard({ canEdit }: { canEdit: boolean }) {
  const settings = useGetGoldLeaseSettingsQuery();
  if (settings.isLoading) return null;
  if (settings.isError || !settings.data) return <QueryError error={settings.error} onRetry={() => settings.refetch()} />;
  return <GoldLeaseSettingsForm key={settings.data.version} settings={settings.data} canEdit={canEdit} />;
}

function GoldLeaseSettingsForm({ settings, canEdit }: { settings: GoldLeaseSettings; canEdit: boolean }) {
  const [termMonths, setTermMonths] = useState(String(settings.termMonths));
  const [minGrams, setMinGrams] = useState(ugToGramsInput(settings.minQuantityUg));
  const [percent, setPercent] = useState(settings.monthlyPercent);
  const [payAccrued, setPayAccrued] = useState(settings.payAccruedOnEarlyClose);
  const [selfServe, setSelfServe] = useState(settings.customerSelfServe);
  const [terms, setTerms] = useState(settings.terms.text);
  const [patch, patchState] = usePatchGoldLeaseSettingsMutation();

  const term = Number(termMonths);
  const minUg = gramsInputToUg(minGrams);
  const pctMatch = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(percent.trim());
  const bps = pctMatch ? Number(pctMatch[1]) * 100 + Number((pctMatch[2] ?? "").padEnd(2, "0")) : NaN;
  const errors = [
    !Number.isInteger(term) || term < 1 || term > 60 ? "Term must be 1–60 months." : null,
    minUg == null ? "Minimum must be grams with up to 3 decimals." : null,
    !Number.isInteger(bps) || bps < 1 || bps > 1000 ? "Monthly bonus must be between 0.01% and 10%." : null,
  ].filter(Boolean) as string[];

  const save = async () => {
    if (errors.length || minUg == null) return;
    try {
      await patch({
        idempotencyKey: newIdempotencyKey(),
        expectedVersion: settings.version,
        termMonths: term,
        minQuantityUg: String(minUg),
        monthlyBps: bps,
        payAccruedOnEarlyClose: payAccrued,
        customerSelfServe: selfServe,
        termsText: terms,
      }).unwrap();
      toast.success("Gold lease settings saved. New leases use them; running leases keep their own terms.");
    } catch (err) {
      const e = parseApiError(err);
      toast.error(e.code === "SETTINGS_VERSION_CONFLICT" ? "Someone else changed these settings. Reload and try again." : e.message);
    }
  };

  return (
    <Surface className="space-y-5 p-5" data-testid="gold-lease-settings">
      <div className="flex items-center gap-2">
        <Settings2 className="size-5 text-[var(--wine-hover)]" aria-hidden />
        <h2 className="text-lg font-bold text-[#241316]">Lease settings</h2>
      </div>
      <p className="text-sm text-[#776a6d]">
        Apply to new leases only. Every lease keeps the term, bonus rate and early-close rule it started with. Terms version: {settings.terms.version}.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="gl-term">Term (months)</Label>
          <Input id="gl-term" inputMode="numeric" value={termMonths} disabled={!canEdit} onChange={(e) => setTermMonths(e.target.value.replace(/\D/g, ""))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="gl-min">Minimum lease (grams)</Label>
          <Input id="gl-min" inputMode="decimal" value={minGrams} disabled={!canEdit} onChange={(e) => setMinGrams(e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="gl-pct">Monthly bonus (%)</Label>
          <Input id="gl-pct" inputMode="decimal" value={percent} disabled={!canEdit} onChange={(e) => setPercent(e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex items-start justify-between gap-4 rounded-xl border border-[#eadfda] p-3 text-sm">
          <span>
            <span className="font-semibold">Pay days held on early close</span>
            <span className="block text-xs text-[#8b7d80]">Adds a final bonus for days since the last 1st.</span>
          </span>
          <Switch checked={payAccrued} onCheckedChange={setPayAccrued} disabled={!canEdit} />
        </label>
        <label className="flex items-start justify-between gap-4 rounded-xl border border-[#eadfda] p-3 text-sm">
          <span>
            <span className="font-semibold">Customers can start leases in the app</span>
            <span className="block text-xs text-[#8b7d80]">Off = only staff can start a lease at the counter.</span>
          </span>
          <Switch checked={selfServe} onCheckedChange={setSelfServe} disabled={!canEdit} />
        </label>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="gl-terms">Lease terms shown to customers</Label>
        <Textarea id="gl-terms" rows={6} value={terms} disabled={!canEdit} onChange={(e) => setTerms(e.target.value)} maxLength={20000} />
        <p className="text-xs text-[#8b7d80]">Changing the text creates a new terms version that customers must accept.</p>
      </div>
      {errors.length && canEdit ? (
        <Notice tone="red">{errors.join(" ")}</Notice>
      ) : null}
      {canEdit ? (
        <div className="flex justify-end">
          <Button onClick={save} disabled={Boolean(errors.length) || patchState.isLoading}>Save settings</Button>
        </div>
      ) : (
        <p className="text-xs text-[#8b7d80]">Only owners and admins can change lease settings.</p>
      )}
    </Surface>
  );
}

/* ─────────────────────────── Lease detail ─────────────────────────── */

export function GoldLeaseDetailPage({ leaseId }: { leaseId: string }) {
  return (
    <GoldLeaseGate title="Gold lease">
      <GoldLeaseDetailInner leaseId={leaseId} />
    </GoldLeaseGate>
  );
}

function GoldLeaseDetailInner({ leaseId }: { leaseId: string }) {
  const access = useGoldLeaseAccess();
  const lease = useGetGoldLeaseQuery(leaseId);
  const [creditLine, setCreditLine] = useState<GoldLeaseLine | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const due = useListGoldLeaseReturnsDueQuery(undefined, { skip: !creditLine });
  const today = istBusinessDateToday();

  if (lease.isLoading) return <PageSkeleton cards={3} />;
  if (lease.isError || !lease.data) return <QueryError error={lease.error} onRetry={() => lease.refetch()} />;
  const l = lease.data;
  const estimate = creditLine ? due.data?.items.find((r) => r.id === creditLine.id) : undefined;

  return (
    <div className="space-y-6" data-testid="gold-lease-detail">
      <PageHeader
        eyebrow={GOLD_LEASE_SECTION}
        back={{ href: "/digital-metals/leases", label: "Gold leases" }}
        icon={Scale}
        title={`Lease ${l.leaseNumber}`}
        meta={
          <>
            <LeaseStatusBadge status={l.status} />
            {l.customer ? (
              <Link href={`/customers/${l.customerId}`} className="font-semibold text-[var(--wine-hover)] hover:underline">
                {l.customer.name}
              </Link>
            ) : null}
            <span>{l.channel === "CUSTOMER_APP" ? "Started in the app" : "Started at the counter"}</span>
          </>
        }
        actions={
          l.canCloseEarly && access.canManage ? (
            <Button variant="outline" onClick={() => setCloseOpen(true)}>Close early</Button>
          ) : null
        }
      />

      {l.dueUnpaidCount > 0 ? (
        <Notice tone="amber" icon={HandCoins} title={`${l.dueUnpaidCount} bonus${l.dueUnpaidCount === 1 ? " is" : "es are"} due`}>
          Credit {l.dueUnpaidCount === 1 ? "it" : "them"} from the schedule below. The grams are worked out at today&apos;s buy rate.
        </Notice>
      ) : null}

      <Surface className="p-5">
        <FactGrid>
          <Fact label="Gold locked" value={l.quantityDisplay} detail={l.status === "ACTIVE" ? "Cannot be sold or redeemed" : `Released ${formatLeaseDate(l.endedOn)}`} />
          <Fact label="Lease value" value={l.leaseValue.amountDisplay} detail={`At ${l.buyRatePerGram.amountDisplay}/g buy rate`} />
          <Fact label="Monthly bonus" value={l.monthlyBonus.amountDisplay} detail={`${l.monthlyPercent}% a month`} />
          <Fact label="Term" value={`${formatLeaseDate(l.startDate)} → ${formatLeaseDate(l.maturityDate)}`} detail={l.status === "ACTIVE" ? `${l.daysToMaturity} days to maturity` : `${l.termMonths} months`} />
          <Fact label="Bonus credited" value={l.bonusCredited.amountDisplay} detail={l.bonusCreditedDisplay} />
          <Fact label="Bonus still to credit" value={l.bonusPending.amountDisplay} detail={`of ${l.bonusScheduled.amountDisplay} scheduled`} />
        </FactGrid>
        {l.status === "CLOSED_EARLY" && l.closeReason ? (
          <p className="mt-4 text-sm text-[#776a6d]">Close reason: {l.closeReason}</p>
        ) : null}
        {l.remarks ? <p className="mt-2 text-sm text-[#776a6d]">Remarks: {l.remarks}</p> : null}
      </Surface>

      <Surface className="space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Coins className="size-5 text-[var(--wine-hover)]" aria-hidden />
          <h2 className="text-lg font-bold text-[#241316]">Bonus schedule</h2>
        </div>
        <LeaseScheduleTable
          lines={l.schedule}
          today={today}
          onCredit={(line) => setCreditLine(line)}
          canCredit={access.canManage}
        />
      </Surface>

      <CreditLeaseReturnDialog
        line={creditLine}
        leaseNumber={l.leaseNumber}
        customerName={l.customer?.name}
        ratePerGramDisplay={due.data?.meta?.buyRatePerGram?.amountDisplay ?? null}
        estimatedDisplay={estimate?.estimatedDisplay ?? null}
        open={Boolean(creditLine)}
        onOpenChange={(open) => {
          if (!open) setCreditLine(null);
        }}
      />
      <CloseLeaseDialog leaseId={l.id} leaseNumber={l.leaseNumber} open={closeOpen} onOpenChange={setCloseOpen} />
    </div>
  );
}

/* ─────────────────────────── Returns due ─────────────────────────── */

const dueRowId = (r: GoldLeaseReturnDueRow) => String(r.id);

export function GoldLeaseReturnsDuePage() {
  return (
    <GoldLeaseGate title="Lease returns due">
      <GoldLeaseReturnsDueInner />
    </GoldLeaseGate>
  );
}

function GoldLeaseReturnsDueInner() {
  const access = useGoldLeaseAccess();
  const today = istBusinessDateToday();
  const [upTo, setUpTo] = useState(today);
  const list = useLoadMoreList<GoldLeaseReturnDueRow>(`due-${upTo}`, dueRowId);
  const due = useListGoldLeaseReturnsDueQuery({ upTo, cursor: list.cursor, limit: 50 });
  const rows = list.merge(due.data?.items ?? []);
  const [credit, setCredit] = useState<GoldLeaseReturnDueRow | null>(null);
  const meta = due.data?.meta;

  const grouped = useMemo(() => {
    const map = new Map<string, GoldLeaseReturnDueRow[]>();
    for (const r of rows) {
      if (!map.has(r.dueDate)) map.set(r.dueDate, []);
      map.get(r.dueDate)!.push(r);
    }
    return [...map.entries()];
  }, [rows]);

  const columns: AdminColumn<GoldLeaseReturnDueRow>[] = [
    {
      key: "customer",
      header: "Customer",
      primary: true,
      cell: (r) => <DmCustomerCell customer={r.customer ?? undefined} fallbackId={r.lease?.leaseNumber} />,
    },
    {
      key: "lease",
      header: "Lease",
      cell: (r) =>
        r.lease ? (
          <Link href={`/digital-metals/leases/${r.lease.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-[var(--wine-hover)] hover:underline">
            {r.lease.leaseNumber}
          </Link>
        ) : (
          "—"
        ),
    },
    {
      key: "covers",
      header: "For",
      cell: (r) => (
        <div className="text-sm">
          <p>{formatLeasePeriod(r)}</p>
          <p className="text-xs text-[#8b7d80]">{leaseLineKindLabel(r)}</p>
        </div>
      ),
      hideOnMobile: true,
    },
    {
      key: "amount",
      header: "Bonus",
      align: "right",
      primary: true,
      cell: (r) => (
        <div>
          <p className="font-bold tabular-nums">{r.amount.amountDisplay}</p>
          <p className="text-xs text-[#8b7d80]">{r.estimatedDisplay ? `≈ ${r.estimatedDisplay}` : "Rate not ready"}</p>
        </div>
      ),
    },
    {
      key: "action",
      header: <span className="sr-only">Action</span>,
      align: "right",
      cell: (r) =>
        r.isDue && access.canManage ? (
          <Button
            size="sm"
            disabled={!meta?.rateReady}
            onClick={(e) => {
              e.stopPropagation();
              setCredit(r);
            }}
          >
            Credit
          </Button>
        ) : (
          <span className="text-xs text-[#8b7d80]">From {formatLeaseDate(r.dueDate)}</span>
        ),
    },
  ];

  return (
    <div className="space-y-6" data-testid="gold-lease-returns-due">
      <PageHeader
        eyebrow={GOLD_LEASE_SECTION}
        back={{ href: "/digital-metals/leases", label: "Gold leases" }}
        icon={HandCoins}
        title="Lease returns due"
        description="Credit each bonus on or after its due date. It is added to the customer's wallet as gold at today's buy rate — no payment, invoice or cash entry."
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-3">
        <StatCard icon={HandCoins} label="Bonuses listed" value={String(meta?.totalCount ?? 0)} detail={`Up to ${formatLeaseDate(upTo)}`} tone="wine" />
        <StatCard icon={Coins} label="Total to credit" value={meta?.totalAmount.amountDisplay ?? "—"} tone="gold" />
        <StatCard
          icon={Scale}
          label="Today's buy rate"
          value={meta?.buyRatePerGram ? `${meta.buyRatePerGram.amountDisplay}/g` : "Not ready"}
          detail={meta?.rateReady ? "Used to convert bonus to grams" : "Publish today's rate to credit"}
          tone={meta?.rateReady ? "green" : "red"}
        />
      </div>
      {meta && !meta.rateReady ? (
        <Notice tone="red" title="Today's gold rate isn't ready">
          Publish a fresh gold rate under Rates &amp; settings before crediting bonuses.
        </Notice>
      ) : null}
      <ListPanel
        toolbar={
          <div className="flex flex-wrap items-end gap-3 p-3">
            <div className="space-y-1">
              <Label htmlFor="due-upto">Show bonuses due up to</Label>
              <Input id="due-upto" type="date" value={upTo} onChange={(e) => setUpTo(e.target.value || today)} className="w-44" />
            </div>
            {upTo !== today ? (
              <Button variant="ghost" size="sm" onClick={() => setUpTo(today)}>Back to today</Button>
            ) : null}
          </div>
        }
      >
        {due.isError ? (
          <QueryError error={due.error} onRetry={() => due.refetch()} />
        ) : due.isLoading ? (
          <PageSkeleton cards={2} />
        ) : rows.length === 0 ? (
          <EmptyState icon={HandCoins} title="Nothing due" detail="Every bonus due up to this date has been credited." />
        ) : (
          <div className="space-y-6">
            {grouped.map(([date, items]) => (
              <section key={date} className="space-y-2">
                <h3 className="px-1 text-sm font-bold text-[var(--wine-strong)]">
                  Due {formatLeaseDate(date)} · {items.length}
                </h3>
                <AdminTable columns={columns} rows={items} getRowId={dueRowId} caption={`Bonuses due ${date}`} />
              </section>
            ))}
            <LoadMoreFooter
              shown={rows.length}
              hasMore={meta?.hasMore}
              loading={due.isFetching}
              noun="bonuses"
              onLoadMore={() => list.loadMore(rows, meta?.nextCursor)}
            />
          </div>
        )}
      </ListPanel>
      <CreditLeaseReturnDialog
        line={credit}
        leaseNumber={credit?.lease?.leaseNumber}
        customerName={credit?.customer?.name}
        ratePerGramDisplay={meta?.buyRatePerGram?.amountDisplay ?? null}
        estimatedDisplay={credit?.estimatedDisplay ?? null}
        open={Boolean(credit)}
        onOpenChange={(open) => {
          if (!open) setCredit(null);
        }}
      />
    </div>
  );
}

