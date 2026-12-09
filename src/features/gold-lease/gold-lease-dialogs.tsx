"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionDialog } from "@/src/components/common/action-dialog";
import { Notice } from "@/src/components/admin-ui/detail-parts";
import { newIdempotencyKey } from "@/src/lib/idempotency";
import { parseApiError } from "@/src/lib/api-error";
import {
  formatLeaseDate,
  formatLeaseGrams,
  formatLeasePeriod,
  gramsInputToUg,
  leaseErrorMessage,
  leaseLineKindLabel,
  ugToGramsInput,
  type GoldLeaseLine,
  type GoldLeaseQuote,
} from "@/src/lib/gold-lease";
import {
  useCloseGoldLeaseMutation,
  useCreateGoldLeaseMutation,
  useCreditGoldLeaseLineMutation,
  useQuoteGoldLeaseCloseMutation,
  useQuoteGoldLeaseMutation,
} from "@/src/store/api/admin-api";
import { LeaseScheduleTable } from "./gold-lease-ui";

/** One idempotency key per opened dialog; retries of the same submit reuse it. */
function useActionKey(open: boolean) {
  const [key, setKey] = useState(() => newIdempotencyKey());
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) setKey(newIdempotencyKey());
    wasOpen.current = open;
  }, [open]);
  return key;
}

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
      <dt className="text-[#7a6d70]">{label}</dt>
      <dd className={strong ? "font-bold tabular-nums text-[#241316]" : "font-medium tabular-nums text-[#241316]"}>{value}</dd>
    </div>
  );
}

/* ─────────────── Credit one lease return ─────────────── */

export function CreditLeaseReturnDialog({
  line,
  leaseNumber,
  customerName,
  ratePerGramDisplay,
  estimatedDisplay,
  open,
  onOpenChange,
}: {
  line: GoldLeaseLine | null;
  leaseNumber?: string;
  customerName?: string;
  ratePerGramDisplay?: string | null;
  estimatedDisplay?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [remarks, setRemarks] = useState("");
  const key = useActionKey(open);
  const [credit] = useCreditGoldLeaseLineMutation();
  useEffect(() => {
    if (!open) setRemarks("");
  }, [open]);
  if (!line) return null;
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Credit lease return"
      description="Adds the bonus to the customer's gold wallet at today's buy rate. No payment, invoice or cash entry is created."
      actionLabel={`Credit ${line.amount.amountDisplay}`}
      onError={(err) => {
        const e = parseApiError(err);
        toast.error(leaseErrorMessage(e.code, e.message));
      }}
      onSubmit={async () => {
        if (!line.id) return false;
        const res = await credit({ lineId: line.id, idempotencyKey: key, remarks: remarks.trim() || undefined }).unwrap();
        toast.success(`${res.line.creditedDisplay ?? "Gold"} credited to ${customerName ?? "the customer"}.`);
      }}
    >
      <dl className="divide-y divide-[#f1e9e5]">
        {leaseNumber ? <Row label="Lease" value={leaseNumber} /> : null}
        {customerName ? <Row label="Customer" value={customerName} /> : null}
        <Row label="For" value={`${leaseLineKindLabel(line)} · ${formatLeasePeriod(line)}`} />
        <Row label="Due" value={formatLeaseDate(line.dueDate)} />
        <Row label="Bonus amount" value={line.amount.amountDisplay} strong />
        {ratePerGramDisplay ? <Row label="Today's buy rate" value={`${ratePerGramDisplay}/g`} /> : null}
        {estimatedDisplay ? <Row label="Gold to credit (approx.)" value={estimatedDisplay} strong /> : null}
      </dl>
      <p className="mt-2 text-xs text-[#8b7d80]">
        The exact grams are worked out on the server at the moment of credit, rounded down to the microgram.
      </p>
      <div className="mt-4 space-y-1.5">
        <Label htmlFor="lease-credit-remarks">Remarks (optional)</Label>
        <Textarea
          id="lease-credit-remarks"
          value={remarks}
          maxLength={500}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="e.g. February lease bonus"
        />
      </div>
    </ActionDialog>
  );
}

/* ─────────────── Start a lease at the counter ─────────────── */

export function StartLeaseDialog({
  customerId,
  customerName,
  availableUg,
  minQuantityUg,
  today,
  open,
  onOpenChange,
  onStarted,
}: {
  customerId: string;
  customerName?: string;
  availableUg: string;
  minQuantityUg: string;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStarted?: (leaseId: string) => void;
}) {
  const [grams, setGrams] = useState("");
  const [consent, setConsent] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [quote, setQuote] = useState<GoldLeaseQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [rateChanged, setRateChanged] = useState(false);
  const key = useActionKey(open);
  const [requestQuote, quoteState] = useQuoteGoldLeaseMutation();
  const [create] = useCreateGoldLeaseMutation();
  const quantityUg = useMemo(() => gramsInputToUg(grams), [grams]);
  const available = Number(availableUg) || 0;
  const minimum = Number(minQuantityUg) || 0;
  const localError =
    grams.trim() === ""
      ? null
      : quantityUg == null
        ? "Enter grams with up to 3 decimals."
        : quantityUg < minimum
          ? `Minimum lease is ${formatLeaseGrams(minimum)}.`
          : quantityUg > available
            ? `Only ${formatLeaseGrams(available)} is available.`
            : null;

  useEffect(() => {
    if (!open) {
      setGrams("");
      setConsent(false);
      setRemarks("");
      setQuote(null);
      setQuoteError(null);
      setRateChanged(false);
    }
  }, [open]);

  useEffect(() => {
    setQuote(null);
    setRateChanged(false);
    setQuoteError(null);
    if (!open || quantityUg == null || localError) return;
    const timer = setTimeout(() => {
      requestQuote({ customerId, quantityUg: String(quantityUg) })
        .unwrap()
        .then((q) => setQuote(q))
        .catch((err) => {
          const e = parseApiError(err);
          setQuoteError(leaseErrorMessage(e.code, e.message));
        });
    }, 400);
    return () => clearTimeout(timer);
  }, [open, quantityUg, localError, customerId, requestQuote]);

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      className="sm:max-w-2xl"
      title="Start a gold lease"
      description={`Locks ${customerName ? `${customerName}'s` : "the customer's"} gold for the lease term. The gold stays in their wallet but cannot be sold or redeemed until it is released.`}
      actionLabel="Start lease"
      submitDisabled={!quote || !consent || quantityUg == null || Boolean(localError) || quoteState.isLoading}
      submitHint={!consent && quote ? "Confirm the customer's consent first." : undefined}
      onError={(err) => {
        const e = parseApiError(err);
        if (e.code === "LEASE_RATE_CHANGED") {
          const details = e.details as { quote?: GoldLeaseQuote }[] | undefined;
          const fresh = Array.isArray(details) ? details[0]?.quote : undefined;
          if (fresh) {
            setQuote(fresh);
            setRateChanged(true);
          }
        }
        toast.error(leaseErrorMessage(e.code, e.message));
      }}
      onSubmit={async () => {
        if (!quote || quantityUg == null) return false;
        const lease = await create({
          customerId,
          idempotencyKey: key,
          quantityUg: String(quantityUg),
          quoteRateVersionId: quote.rateVersionId,
          remarks: remarks.trim() || undefined,
        }).unwrap();
        toast.success(`Lease ${lease.leaseNumber} started. ${lease.quantityDisplay} is locked until ${formatLeaseDate(lease.maturityDate)}.`);
        onStarted?.(lease.id);
      }}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="lease-grams">Gold to lease (grams)</Label>
            <Input
              id="lease-grams"
              inputMode="decimal"
              autoComplete="off"
              value={grams}
              onChange={(e) => setGrams(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder={ugToGramsInput(minimum)}
              aria-invalid={Boolean(localError)}
            />
          </div>
          <button
            type="button"
            className="h-9 rounded-lg border border-[#e6dad6] px-3 text-sm font-semibold text-[var(--wine-strong)] hover:bg-[#fbf8f6]"
            onClick={() => setGrams(ugToGramsInput(available))}
            disabled={available < minimum}
          >
            Use all ({formatLeaseGrams(available)})
          </button>
        </div>
        <p className="text-xs text-[#8b7d80]">
          Available: {formatLeaseGrams(available)} · Minimum: {formatLeaseGrams(minimum)}
        </p>
        {localError ? <p className="text-sm font-medium text-red-700">{localError}</p> : null}
        {quoteError ? <Notice tone="red">{quoteError}</Notice> : null}
        {quoteState.isLoading ? <p className="text-sm text-[#8b7d80]">Working out the schedule…</p> : null}
        {quote ? (
          <div className="space-y-3">
            {rateChanged ? (
              <Notice tone="amber" title="The gold rate changed">
                The amounts below use the new rate. Check them with the customer, then start the lease again.
              </Notice>
            ) : null}
            <dl className="grid gap-x-6 sm:grid-cols-2">
              <Row label="Buy rate" value={`${quote.buyRatePerGram.amountDisplay}/g`} />
              <Row label="Lease value" value={quote.leaseValue.amountDisplay} strong />
              <Row label="Monthly bonus" value={`${quote.monthlyBonus.amountDisplay} (${quote.monthlyPercent}%)`} />
              <Row label="Total expected bonus" value={quote.totalBonus.amountDisplay} strong />
              <Row label="Starts" value={formatLeaseDate(quote.startDate)} />
              <Row label="Matures" value={formatLeaseDate(quote.maturityDate)} />
            </dl>
            <details className="rounded-xl border border-[#eadfda] p-3">
              <summary className="cursor-pointer text-sm font-semibold text-[var(--wine-strong)]">
                See bonus schedule ({quote.schedule.length} payments)
              </summary>
              <div className="mt-3">
                <LeaseScheduleTable lines={quote.schedule} today={today} compact />
              </div>
            </details>
            <div className="space-y-1.5">
              <Label htmlFor="lease-remarks">Remarks (optional)</Label>
              <Textarea id="lease-remarks" value={remarks} maxLength={500} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <label className="flex items-start gap-2.5 text-sm">
              <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
              <span>
                The customer has seen these amounts and agreed to the lease terms (version {quote.terms.version}).
              </span>
            </label>
          </div>
        ) : null}
      </div>
    </ActionDialog>
  );
}

/* ─────────────── Close a lease early ─────────────── */

export function CloseLeaseDialog({
  leaseId,
  leaseNumber,
  open,
  onOpenChange,
}: {
  leaseId: string;
  leaseNumber: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [reason, setReason] = useState("");
  const key = useActionKey(open);
  const [loadQuote, quoteState] = useQuoteGoldLeaseCloseMutation();
  const [close] = useCloseGoldLeaseMutation();
  useEffect(() => {
    if (open) {
      setReason("");
      loadQuote(leaseId);
    }
  }, [open, leaseId, loadQuote]);
  const q = quoteState.data;
  const quoteErr = quoteState.error ? parseApiError(quoteState.error) : null;
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Close lease ${leaseNumber} early`}
      description="The leased gold becomes available in the customer's wallet straight away. Bonuses already credited stay with the customer."
      actionLabel={q?.atMaturity ? "Release gold" : "Close lease"}
      submitDisabled={!q}
      onError={(err) => {
        const e = parseApiError(err);
        toast.error(leaseErrorMessage(e.code, e.message));
      }}
      onSubmit={async () => {
        const lease = await close({ leaseId, idempotencyKey: key, reason: reason.trim() || undefined }).unwrap();
        toast.success(`Lease ${lease.leaseNumber} ${lease.status === "MATURED" ? "matured" : "closed"}. ${lease.quantityDisplay} released.`);
      }}
    >
      {quoteState.isLoading ? <p className="text-sm text-[#8b7d80]">Checking the lease…</p> : null}
      {quoteErr ? <Notice tone="red">{leaseErrorMessage(quoteErr.code, quoteErr.message)}</Notice> : null}
      {q ? (
        <div className="space-y-3">
          {q.atMaturity ? (
            <Notice tone="blue">This lease has reached maturity. Closing it now releases the gold as a normal maturity.</Notice>
          ) : null}
          <dl className="divide-y divide-[#f1e9e5]">
            <Row label="Close date" value={formatLeaseDate(q.closeDate)} />
            <Row label="Gold released" value={q.releaseQuantityDisplay} strong />
            {!q.atMaturity ? (
              <>
                <Row
                  label="Final bonus for days held"
                  value={q.finalBonus ? `${q.finalBonus.amountDisplay} (${q.finalBonusDays} days)` : "None"}
                  strong
                />
                <Row
                  label="Future bonuses cancelled"
                  value={`${q.cancelledLines}${q.cancelledBonus ? ` · ${q.cancelledBonus.amountDisplay}` : ""}`}
                />
              </>
            ) : null}
            <Row label="Due bonuses still to credit" value={String(q.unpaidDueLines.length)} />
          </dl>
          <div className="space-y-1.5">
            <Label htmlFor="lease-close-reason">Reason (optional)</Label>
            <Textarea id="lease-close-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
      ) : null}
    </ActionDialog>
  );
}
