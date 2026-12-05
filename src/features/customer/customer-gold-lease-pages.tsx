"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, CircleDashed, Clock3, Info, Lock, XCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { CkBadge, CkBar, CkNote, CkStats } from "@/src/components/customer/customer-kit";
import { useCustomerTenant } from "@/src/components/customer/customer-tenant-context";
import { customerPath } from "@/src/lib/customer-tenant";
import { newIdempotencyKey } from "@/src/lib/idempotency";
import { parseApiError } from "@/src/lib/api-error";
import { istBusinessDateToday } from "@/src/lib/ist-business-date";
import {
  formatLeaseDate,
  formatLeaseGrams,
  formatLeasePeriod,
  gramsInputToUg,
  leaseErrorMessage,
  leaseLineKindLabel,
  leaseLineState,
  leaseStatusLabel,
  ugToGramsInput,
  type GoldLeaseLine,
  type GoldLeaseQuote,
  type GoldLeaseSummary,
} from "@/src/lib/gold-lease";
import {
  useCloseCustomerGoldLeaseMutation,
  useCreateCustomerGoldLeaseMutation,
  useGetCustomerGoldLeaseCapabilityQuery,
  useGetCustomerGoldLeaseQuery,
  useListCustomerGoldLeasesQuery,
  useQuoteCustomerGoldLeaseCloseMutation,
  useQuoteCustomerGoldLeaseMutation,
} from "@/src/store/api/customer-api";
import {
  CustomerDmPageShell,
  CustomerDmSectionTitle,
  CustomerDmSurface,
  DM_INK,
  DM_MUTED,
} from "@/src/features/customer/customer-digital-metals-shared";

function statusTone(status: string) {
  if (status === "ACTIVE") return "ok" as const;
  if (status === "MATURED") return "blue" as const;
  return "warn" as const;
}

function LeaseCard({ lease, href }: { lease: GoldLeaseSummary; href: string }) {
  return (
    <li>
      <Link
        href={href}
        className="block rounded-[1.15rem] border border-[var(--ck-line)] bg-white p-4 transition hover:bg-[#fdfbf8]"
        data-testid={`customer-gold-lease-${lease.id}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={cn("text-[0.95rem] font-semibold", DM_INK)}>
              {lease.quantityDisplay} locked
            </p>
            <p className={cn("text-xs", DM_MUTED)}>
              Lease {lease.leaseNumber} · {formatLeaseDate(lease.startDate)} → {formatLeaseDate(lease.maturityDate)}
            </p>
          </div>
          <CkBadge tone={statusTone(lease.status)} dot>
            {leaseStatusLabel(lease.status)}
          </CkBadge>
        </div>
        {lease.status === "ACTIVE" ? <CkBar percent={lease.progress.percent} className="mt-3" /> : null}
        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div>
            <dt className={DM_MUTED}>Bonus received</dt>
            <dd className={cn("font-semibold tabular-nums", DM_INK)}>
              {lease.bonusCredited.amountDisplay} · {lease.bonusCreditedDisplay}
            </dd>
          </div>
          <div className="text-right">
            <dt className={DM_MUTED}>{lease.status === "ACTIVE" ? "Next bonus" : "Ended"}</dt>
            <dd className={cn("font-semibold tabular-nums", DM_INK)}>
              {lease.status === "ACTIVE"
                ? lease.nextReturn
                  ? `${lease.nextReturn.amount.amountDisplay} · ${formatLeaseDate(lease.nextReturn.dueDate)}`
                  : "—"
                : formatLeaseDate(lease.endedOn)}
            </dd>
          </div>
        </dl>
      </Link>
    </li>
  );
}

/* ─────────────────────────── My leases ─────────────────────────── */

export function CustomerGoldLeaseListPage() {
  const { tenantSlug } = useCustomerTenant();
  const [tab, setTab] = useState<"ACTIVE" | "DONE">("ACTIVE");
  const capability = useGetCustomerGoldLeaseCapabilityQuery();
  const leases = useListCustomerGoldLeasesQuery({ status: tab === "ACTIVE" ? "ACTIVE" : "MATURED,CLOSED_EARLY", limit: 50 });
  const back = customerPath(tenantSlug, "digital-metals");

  if (capability.isLoading) return <PageSkeleton cards={2} />;
  if (capability.data && !capability.data.enabled) {
    return (
      <CustomerDmPageShell title="Gold lease" backHref={back} narrow>
        <CkNote icon={Info}>Gold lease isn&apos;t available from your jeweller right now.</CkNote>
      </CustomerDmPageShell>
    );
  }
  const cap = capability.data;
  const items = leases.data?.items ?? [];

  return (
    <CustomerDmPageShell
      title="Gold lease"
      subtitle={cap ? `Lock gold for ${cap.termMonths} months and earn ${cap.monthlyPercent}% a month, added to your wallet as gold.` : undefined}
      backHref={back}
      backLabel="Digital gold"
      testId="customer-gold-lease-list"
      actions={
        cap?.canStart ? (
          <Button asChild>
            <Link href={customerPath(tenantSlug, "digital-metals", "lease-new")}>Start a lease</Link>
          </Button>
        ) : null
      }
    >
      {cap && !cap.canStart && cap.blockers.length ? (
        <CkNote icon={Info} className="mb-4">
          {cap.blockers[0].message}
        </CkNote>
      ) : null}
      <div role="tablist" aria-label="Leases" className="mb-4 inline-flex rounded-xl border border-[var(--ck-line)] bg-white p-1">
        {(
          [
            ["ACTIVE", "Active"],
            ["DONE", "Completed"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "rounded-lg px-4 py-1.5 text-sm font-semibold",
              tab === key ? "bg-[var(--customer-primary,#730321)] text-white" : "text-[var(--ck-ink-2)]",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {leases.isError ? (
        <QueryError error={leases.error} onRetry={() => leases.refetch()} />
      ) : leases.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading leases…</p>
      ) : items.length === 0 ? (
        <CustomerDmSurface>
          <p className={cn("text-sm", DM_MUTED)}>
            {tab === "ACTIVE"
              ? "You have no active gold lease. Your gold stays yours while it is leased, and the monthly bonus is added to your wallet as gold."
              : "Completed and closed leases will appear here."}
          </p>
          {tab === "ACTIVE" && cap?.canStart ? (
            <Button asChild className="mt-4">
              <Link href={customerPath(tenantSlug, "digital-metals", "lease-new")}>Start a lease</Link>
            </Button>
          ) : null}
        </CustomerDmSurface>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((l) => (
            <LeaseCard key={l.id} lease={l} href={customerPath(tenantSlug, "digital-metals", "lease", l.id)} />
          ))}
        </ul>
      )}
    </CustomerDmPageShell>
  );
}

/* ─────────────────────────── Start a lease ─────────────────────────── */

function ScheduleList({ lines, today }: { lines: GoldLeaseLine[]; today: string }) {
  return (
    <ul className="divide-y divide-[var(--ck-line-soft)] overflow-hidden rounded-[1rem] border border-[var(--ck-line)]">
      {lines.map((line) => {
        const state = leaseLineState(line, today);
        const Icon =
          state === "credited" ? CheckCircle2 : state === "due" ? Clock3 : state === "cancelled" ? XCircle : CircleDashed;
        const cls =
          state === "credited"
            ? "text-[var(--ck-ok)]"
            : state === "due"
              ? "text-[var(--ck-warn)]"
              : "text-[var(--ck-muted)]";
        return (
          <li key={line.id ?? line.seq} className={cn("flex items-center gap-3 px-3.5 py-2.5", state === "cancelled" && "opacity-60")}>
            <Icon className={cn("size-4 shrink-0", cls)} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className={cn("text-[0.85rem] font-medium", DM_INK, state === "cancelled" && "line-through")}>
                {formatLeaseDate(line.dueDate)}
              </p>
              <p className={cn("truncate text-xs", DM_MUTED)}>
                {formatLeasePeriod(line)} · {leaseLineKindLabel(line)}
                {state === "credited" && line.creditedDisplay ? ` · ${line.creditedDisplay} added` : ""}
                {state === "due" ? " · being processed by the store" : ""}
                {state === "cancelled" ? " · cancelled (closed early)" : ""}
              </p>
            </div>
            <p className={cn("shrink-0 text-[0.85rem] font-semibold tabular-nums", DM_INK, state === "cancelled" && "line-through")}>
              {line.amount.amountDisplay}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

export function CustomerGoldLeaseStartPage() {
  const { tenantSlug } = useCustomerTenant();
  const router = useRouter();
  const capability = useGetCustomerGoldLeaseCapabilityQuery();
  const [grams, setGrams] = useState("");
  const [step, setStep] = useState<"amount" | "review">("amount");
  const [quote, setQuote] = useState<GoldLeaseQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [rateChanged, setRateChanged] = useState(false);
  const [confirmKey, setConfirmKey] = useState(() => newIdempotencyKey());
  const [requestQuote, quoteState] = useQuoteCustomerGoldLeaseMutation();
  const [create, createState] = useCreateCustomerGoldLeaseMutation();
  const today = istBusinessDateToday();
  const cap = capability.data;
  const quantityUg = useMemo(() => gramsInputToUg(grams), [grams]);
  const available = Number(cap?.availableUg ?? 0);
  const minimum = Number(cap?.minQuantityUg ?? 0);
  const localError =
    grams.trim() === ""
      ? null
      : quantityUg == null
        ? "Enter grams with up to 3 decimals."
        : quantityUg < minimum
          ? `Minimum lease is ${formatLeaseGrams(minimum)}.`
          : quantityUg > available
            ? `You have ${formatLeaseGrams(available)} available.`
            : null;

  useEffect(() => {
    setQuote(null);
    setQuoteError(null);
    setRateChanged(false);
    if (quantityUg == null || localError || step !== "amount") return;
    const timer = setTimeout(() => {
      requestQuote({ quantityUg: String(quantityUg), idempotencyKey: newIdempotencyKey() })
        .unwrap()
        .then(setQuote)
        .catch((err) => {
          const e = parseApiError(err);
          setQuoteError(leaseErrorMessage(e.code, e.message));
        });
    }, 400);
    return () => clearTimeout(timer);
    // `step` is intentionally not a dependency: going back to "amount" keeps the quote until the grams change.
  }, [quantityUg, localError, requestQuote]);

  const listHref = customerPath(tenantSlug, "digital-metals", "lease");
  if (capability.isLoading) return <PageSkeleton cards={2} />;
  if (!cap?.enabled || !cap.canStart) {
    return (
      <CustomerDmPageShell title="Start a gold lease" backHref={listHref} narrow>
        <CkNote icon={Info}>{cap?.blockers?.[0]?.message ?? "Gold lease isn't available right now."}</CkNote>
      </CustomerDmPageShell>
    );
  }

  const confirm = async () => {
    if (!quote || quantityUg == null) return;
    try {
      const lease = await create({
        quantityUg: String(quantityUg),
        quoteRateVersionId: quote.rateVersionId,
        termsVersionAccepted: quote.terms.version,
        idempotencyKey: confirmKey,
      }).unwrap();
      toast.success(`Lease started. ${lease.quantityDisplay} is locked until ${formatLeaseDate(lease.maturityDate)}.`);
      router.replace(customerPath(tenantSlug, "digital-metals", "lease", lease.id));
    } catch (err) {
      const e = parseApiError(err);
      if (e.code === "LEASE_RATE_CHANGED") {
        const details = e.details as { quote?: GoldLeaseQuote }[] | undefined;
        const fresh = Array.isArray(details) ? details[0]?.quote : undefined;
        if (fresh) {
          setQuote(fresh);
          setRateChanged(true);
          setConfirmKey(newIdempotencyKey());
        }
      } else if (e.code === "LEASE_TERMS_NOT_ACCEPTED") {
        setAccepted(false);
        setConfirmKey(newIdempotencyKey());
        capability.refetch();
      }
      toast.error(leaseErrorMessage(e.code, e.message));
    }
  };

  if (step === "review" && quote) {
    return (
      <CustomerDmPageShell title="Review your lease" backHref={listHref} narrow testId="customer-gold-lease-review">
        <div className="space-y-4">
          {rateChanged ? (
            <CkNote tone="warn" icon={Info}>
              The gold rate changed. These amounts use the new rate — please check them and confirm again.
            </CkNote>
          ) : null}
          <CustomerDmSurface>
            <p className={cn("text-xs", DM_MUTED)}>Gold to lock</p>
            <p className={cn("text-[2rem] font-bold leading-tight tabular-nums", DM_INK)}>{quote.quantityDisplay}</p>
            <CkStats
              className="mt-4"
              items={[
                { label: "Lease value", value: quote.leaseValue.amountDisplay },
                { label: "Monthly bonus", value: quote.monthlyBonus.amountDisplay },
                { label: "Total bonus", value: quote.totalBonus.amountDisplay },
              ]}
            />
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className={DM_MUTED}>Buy rate today</dt><dd className="font-medium tabular-nums">{quote.buyRatePerGram.amountDisplay}/g</dd></div>
              <div className="flex justify-between"><dt className={DM_MUTED}>Starts</dt><dd className="font-medium">{formatLeaseDate(quote.startDate)}</dd></div>
              <div className="flex justify-between"><dt className={DM_MUTED}>Matures</dt><dd className="font-medium">{formatLeaseDate(quote.maturityDate)}</dd></div>
            </dl>
          </CustomerDmSurface>
          <CustomerDmSurface>
            <CustomerDmSectionTitle>Bonus schedule</CustomerDmSectionTitle>
            <div className="mt-3">
              <ScheduleList lines={quote.schedule} today={today} />
            </div>
          </CustomerDmSurface>
          <CkNote icon={Lock}>
            Your {quote.quantityDisplay} stays in your wallet but can&apos;t be sold or redeemed until {formatLeaseDate(quote.maturityDate)}.
            Each bonus is added as gold on its due date at that day&apos;s buy rate, and you can sell bonus gold any time.
            You can close the lease early; bonus already received stays with you.
          </CkNote>
          {cap.terms?.text ? (
            <details className="rounded-[1rem] border border-[var(--ck-line)] bg-white p-3 text-sm">
              <summary className="cursor-pointer font-semibold">Read the lease terms</summary>
              <p className="mt-2 whitespace-pre-wrap text-[0.8rem] leading-relaxed text-[var(--ck-ink-2)]">{cap.terms.text}</p>
            </details>
          ) : null}
          <label className="flex items-start gap-2.5 text-sm">
            <Checkbox checked={accepted} onCheckedChange={(v) => setAccepted(v === true)} className="mt-0.5" />
            <span>I agree to the gold lease terms (version {quote.terms.version}).</span>
          </label>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep("amount")} disabled={createState.isLoading}>Back</Button>
            <Button className="flex-1" onClick={confirm} disabled={!accepted || createState.isLoading}>
              {createState.isLoading ? "Starting…" : "Confirm lease"}
            </Button>
          </div>
        </div>
      </CustomerDmPageShell>
    );
  }

  return (
    <CustomerDmPageShell
      title="Start a gold lease"
      subtitle={`Lock at least ${formatLeaseGrams(minimum)} for ${cap.termMonths} months and earn ${cap.monthlyPercent}% a month as gold.`}
      backHref={listHref}
      narrow
      testId="customer-gold-lease-start"
    >
      <div className="space-y-4">
        <CustomerDmSurface>
          <Label htmlFor="cgl-grams">Gold to lease (grams)</Label>
          <Input
            id="cgl-grams"
            inputMode="decimal"
            autoComplete="off"
            className="mt-2 text-lg"
            value={grams}
            onChange={(e) => setGrams(e.target.value.replace(/[^\d.]/g, ""))}
            placeholder={ugToGramsInput(minimum)}
            aria-invalid={Boolean(localError)}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {[10, 20, 50].map((g) =>
              g * 1_000_000 <= available && g * 1_000_000 >= minimum ? (
                <button key={g} type="button" className="rounded-full border border-[var(--ck-line)] px-3 py-1 text-sm" onClick={() => setGrams(String(g))}>
                  {g} g
                </button>
              ) : null,
            )}
            {available >= minimum ? (
              <button type="button" className="rounded-full border border-[var(--ck-line)] px-3 py-1 text-sm" onClick={() => setGrams(ugToGramsInput(available))}>
                All available
              </button>
            ) : null}
          </div>
          <p className={cn("mt-3 text-xs", DM_MUTED)}>
            Available: {formatLeaseGrams(available)} · Buy rate today: {cap.buyRatePerGram?.amountDisplay ?? "—"}/g
          </p>
          {localError ? <p className="mt-2 text-sm font-medium text-[var(--ck-bad)]">{localError}</p> : null}
          {quoteError ? <p className="mt-2 text-sm font-medium text-[var(--ck-bad)]">{quoteError}</p> : null}
        </CustomerDmSurface>
        {quoteState.isLoading ? <p className="text-sm text-muted-foreground">Working out your bonus…</p> : null}
        {quote ? (
          <CustomerDmSurface>
            <CkStats
              items={[
                { label: "Lease value", value: quote.leaseValue.amountDisplay },
                { label: "Monthly bonus", value: quote.monthlyBonus.amountDisplay },
                { label: "Matures", value: formatLeaseDate(quote.maturityDate) },
              ]}
            />
            <p className={cn("mt-3 text-sm", DM_INK)}>
              Expected total bonus: <strong>{quote.totalBonus.amountDisplay}</strong> over {quote.schedule.length} payments.
            </p>
          </CustomerDmSurface>
        ) : null}
        <Button className="w-full" disabled={!quote || Boolean(localError)} onClick={() => setStep("review")}>
          Continue
        </Button>
      </div>
    </CustomerDmPageShell>
  );
}

/* ─────────────────────────── Lease detail ─────────────────────────── */

export function CustomerGoldLeaseDetailPage({ leaseId }: { leaseId: string }) {
  const { tenantSlug } = useCustomerTenant();
  const lease = useGetCustomerGoldLeaseQuery(leaseId);
  const [closing, setClosing] = useState(false);
  const today = istBusinessDateToday();
  const listHref = customerPath(tenantSlug, "digital-metals", "lease");
  if (lease.isLoading) return <PageSkeleton cards={2} />;
  if (lease.isError || !lease.data) {
    return (
      <CustomerDmPageShell title="Gold lease" backHref={listHref} narrow>
        <QueryError error={lease.error} onRetry={() => lease.refetch()} />
      </CustomerDmPageShell>
    );
  }
  const l = lease.data;
  return (
    <CustomerDmPageShell title={`Lease ${l.leaseNumber}`} backHref={listHref} backLabel="My leases" narrow testId="customer-gold-lease-detail">
      <div className="space-y-4">
        <CustomerDmSurface>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={cn("text-xs", DM_MUTED)}>{l.status === "ACTIVE" ? "Gold locked" : "Gold released"}</p>
              <p className={cn("text-[2rem] font-bold leading-tight tabular-nums", DM_INK)}>{l.quantityDisplay}</p>
            </div>
            <CkBadge tone={statusTone(l.status)} dot>{leaseStatusLabel(l.status)}</CkBadge>
          </div>
          {l.status === "ACTIVE" ? (
            <>
              <CkBar percent={l.progress.percent} className="mt-3" />
              <p className={cn("mt-2 flex items-center gap-1.5 text-xs", DM_MUTED)}>
                <CalendarClock className="size-3.5" aria-hidden />
                Matures {formatLeaseDate(l.maturityDate)} · {l.daysToMaturity} days left
              </p>
            </>
          ) : (
            <p className={cn("mt-2 text-xs", DM_MUTED)}>
              {l.status === "MATURED" ? "Matured" : "Closed early"} on {formatLeaseDate(l.endedOn)} · the gold is back in your available balance.
            </p>
          )}
          <CkStats
            className="mt-4"
            items={[
              { label: "Bonus received", value: l.bonusCredited.amountDisplay },
              { label: "Gold added", value: l.bonusCreditedDisplay },
              { label: "Still to come", value: l.bonusPending.amountDisplay },
            ]}
          />
          <dl className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className={DM_MUTED}>Lease value</dt><dd className="font-medium tabular-nums">{l.leaseValue.amountDisplay}</dd></div>
            <div className="flex justify-between"><dt className={DM_MUTED}>Monthly bonus</dt><dd className="font-medium tabular-nums">{l.monthlyBonus.amountDisplay} ({l.monthlyPercent}%)</dd></div>
            <div className="flex justify-between"><dt className={DM_MUTED}>Started</dt><dd className="font-medium">{formatLeaseDate(l.startDate)}</dd></div>
            {l.nextReturn ? (
              <div className="flex justify-between"><dt className={DM_MUTED}>Next bonus</dt><dd className="font-medium">{l.nextReturn.amount.amountDisplay} · {formatLeaseDate(l.nextReturn.dueDate)}</dd></div>
            ) : null}
          </dl>
        </CustomerDmSurface>
        <CustomerDmSurface>
          <CustomerDmSectionTitle>Bonus schedule</CustomerDmSectionTitle>
          <div className="mt-3">
            <ScheduleList lines={l.schedule} today={today} />
          </div>
        </CustomerDmSurface>
        {l.canCloseEarly ? (
          closing ? (
            <CloseLeasePanel leaseId={l.id} onDone={() => setClosing(false)} />
          ) : (
            <Button variant="outline" className="w-full" onClick={() => setClosing(true)}>
              Close lease early
            </Button>
          )
        ) : null}
      </div>
    </CustomerDmPageShell>
  );
}

function CloseLeasePanel({ leaseId, onDone }: { leaseId: string; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [closeKey] = useState(() => newIdempotencyKey());
  const [loadQuote, quoteState] = useQuoteCustomerGoldLeaseCloseMutation();
  const [close, closeState] = useCloseCustomerGoldLeaseMutation();
  useEffect(() => {
    loadQuote({ leaseId, idempotencyKey: newIdempotencyKey() });
  }, [leaseId, loadQuote]);
  const q = quoteState.data;
  const err = quoteState.error ? parseApiError(quoteState.error) : null;
  return (
    <CustomerDmSurface testId="customer-gold-lease-close">
      <CustomerDmSectionTitle>Close lease early</CustomerDmSectionTitle>
      {quoteState.isLoading ? <p className="mt-2 text-sm text-muted-foreground">Checking your lease…</p> : null}
      {err ? <p className="mt-2 text-sm text-[var(--ck-bad)]">{leaseErrorMessage(err.code, err.message)}</p> : null}
      {q ? (
        <div className="mt-3 space-y-3">
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className={DM_MUTED}>Gold released today</dt><dd className="font-semibold">{q.releaseQuantityDisplay}</dd></div>
            {!q.atMaturity ? (
              <>
                <div className="flex justify-between">
                  <dt className={DM_MUTED}>Final bonus for days held</dt>
                  <dd className="font-semibold">{q.finalBonus ? `${q.finalBonus.amountDisplay} (${q.finalBonusDays} days)` : "None"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className={DM_MUTED}>Future bonuses cancelled</dt>
                  <dd className="font-semibold">{q.cancelledLines}{q.cancelledBonus ? ` · ${q.cancelledBonus.amountDisplay}` : ""}</dd>
                </div>
              </>
            ) : null}
          </dl>
          <CkNote icon={Info}>Bonuses already added to your wallet stay with you. Any bonus that is due is still paid by the store.</CkNote>
          <div className="space-y-1.5">
            <Label htmlFor="cgl-reason">Reason (optional)</Label>
            <Textarea id="cgl-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onDone} disabled={closeState.isLoading}>Keep lease</Button>
            <Button
              className="flex-1"
              disabled={closeState.isLoading}
              onClick={async () => {
                try {
                  const res = await close({ leaseId, idempotencyKey: closeKey, reason: reason.trim() || undefined }).unwrap();
                  toast.success(`${res.quantityDisplay} is now available in your wallet.`);
                  onDone();
                } catch (e) {
                  const p = parseApiError(e);
                  toast.error(leaseErrorMessage(p.code, p.message));
                }
              }}
            >
              {closeState.isLoading ? "Closing…" : "Close lease"}
            </Button>
          </div>
        </div>
      ) : null}
    </CustomerDmSurface>
  );
}

/** Small card for the Digital Gold home: active lease summary + entry point. */
export function CustomerGoldLeaseHomeCard() {
  const { tenantSlug } = useCustomerTenant();
  const capability = useGetCustomerGoldLeaseCapabilityQuery();
  const active = useListCustomerGoldLeasesQuery({ status: "ACTIVE", limit: 50 }, { skip: !capability.data?.enabled });
  const cap = capability.data;
  if (!cap?.enabled) return null;
  const leases = active.data?.items ?? [];
  const lockedUg = leases.reduce((sum, l) => sum + Number(l.quantityUg), 0);
  const next = leases
    .map((l) => l.nextReturn)
    .filter((n): n is NonNullable<typeof n> => Boolean(n))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  return (
    <section data-testid="customer-gold-lease-card">
      <div className="flex items-end justify-between gap-3">
        <CustomerDmSectionTitle>Gold lease</CustomerDmSectionTitle>
        <Link href={customerPath(tenantSlug, "digital-metals", "lease")} className="text-sm font-semibold text-[var(--customer-primary,#730321)] underline-offset-4 hover:underline">
          {leases.length ? "View" : "Learn more"}
        </Link>
      </div>
      <div className="mt-3 rounded-[1.15rem] border border-[var(--ck-line)] bg-white p-4">
        {leases.length ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className={cn("text-[0.95rem] font-semibold", DM_INK)}>
                {formatLeaseGrams(lockedUg)} locked in {leases.length} lease{leases.length === 1 ? "" : "s"}
              </p>
              <p className={cn("text-xs", DM_MUTED)}>
                {next ? `Next bonus ${next.amount.amountDisplay} on ${formatLeaseDate(next.dueDate)}` : "All bonuses paid"}
              </p>
            </div>
            <Lock className="size-5 text-[var(--ck-gold,#b8913f)]" aria-hidden />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={cn("text-sm", DM_INK)}>
              Earn {cap.monthlyPercent}% a month on your gold, added as gold. Your gold stays yours.
            </p>
            {cap.canStart ? (
              <Button asChild size="sm">
                <Link href={customerPath(tenantSlug, "digital-metals", "lease-new")}>Start a lease</Link>
              </Button>
            ) : cap.selfServe === false ? (
              <span className={cn("text-xs", DM_MUTED)}>Visit the store to start a lease</span>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
