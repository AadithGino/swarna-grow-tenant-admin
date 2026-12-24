"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Clock3, HandCoins, IndianRupee, Landmark, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PageHeader, StatCard, Surface } from "@/src/components/common/page-parts";
import { EmptyState, PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { StatusBadge } from "@/src/components/common/status-badge";
import {
  AdminTable,
  IdChip,
  ListPanel,
  LoadMoreFooter,
  type AdminColumn,
} from "@/src/components/admin-ui/admin-table";
import {
  FilterBar,
  FilterDateRange,
  FilterSearch,
  FilterSelect,
  QuickViews,
  useDebouncedValue,
} from "@/src/components/admin-ui/filter-bar";
import { defaultListRangeFrom, defaultListRangeTo } from "@/src/lib/list-date-range";
import { DetailLayout, Fact, FactGrid, Notice, Timeline, type TimelineStep } from "@/src/components/admin-ui/detail-parts";
import { useLoadMoreList } from "@/src/hooks/use-load-more-list";
import { toastApiError } from "@/src/lib/api-error";
import { formatInrPerGramFromPaise } from "@/src/lib/digital-metals-display";
import { newIdempotencyKey } from "@/src/lib/idempotency";
import { useAppSelector } from "@/src/store/hooks";
import { hasPermission } from "@/src/lib/permissions";
import { useAdminProductName } from "@/src/components/brand/tenant-branding";
import { SellCashPayoutButton } from "@/src/features/customers/counter/sell-cash-payout-button";
import { SELL_PAYMENT_DISPLAY } from "@/src/lib/plain-language-labels";
import { rupeesToPaise } from "@/src/lib/ui-amount-conversion";
import {
  useApproveDigitalMetalsSellOrderMutation,
  useGetDigitalMetalsSellOrderQuery,
  useGetDigitalMetalsSellOrdersQuery,
  useGetDigitalMetalsSellOrdersSummaryQuery,
  useRecordDigitalMetalsSellPaymentMutation,
} from "@/src/store/api/admin-api";
import { useDigitalMetalsServerEntitlement } from "./digital-metals-admin-shared";
import { AdminDigitalMetalsDocumentPanel } from "./digital-metals-admin-document-panel";
import { filterSellRowsBySearch, type SellAdminRow } from "./digital-metals-sell-admin-shared";
import {
  DigitalMetalsSellBankPanel,
  DigitalMetalsSellCustomerPanel,
  DigitalMetalsSellQuotePanel,
} from "./digital-metals-sell-order-detail-parts";
import {
  DM_SECTION,
  DmAdminAccountNumber,
  DmCustomerCell,
  DmGate,
  MetalPill,
  dmInr,
  dmWeight,
  shortDateTime,
  timeAgo,
} from "./digital-metals-admin-ui";

const SELL_STATUS_OPTIONS = [
  { value: "ALL", label: "All" },
  { value: "PENDING_APPROVAL", label: "Previous requests" },
  { value: "PAYABLE_OPEN", label: "Payment pending" },
  { value: "SETTLED", label: "Paid" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "EXPIRED", label: "Expired" },
];

const METAL_OPTIONS = [
  { value: "ALL", label: "All metals" },
  { value: "GOLD", label: "Gold" },
  { value: "SILVER", label: "Silver" },
];

const rowId = (r: SellAdminRow) => String(r.id);

function periodLabel(from: string, to: string) {
  if (from && to) return `${from} → ${to}`;
  if (from) return `from ${from}`;
  if (to) return `until ${to}`;
  return "all dates";
}

export function DigitalMetalsSellsPage() {
  const ent = useDigitalMetalsServerEntitlement();
  const [status, setStatus] = useState("PAYABLE_OPEN");
  const [metal, setMetal] = useState("ALL");
  const [from, setFrom] = useState(defaultListRangeFrom);
  const [to, setTo] = useState(defaultListRangeTo);
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search.trim(), 350);
  const q = debounced.length >= 4 ? debounced : undefined;
  const range = { ...(from ? { from } : {}), ...(to ? { to } : {}), ...(metal !== "ALL" ? { metal } : {}) };
  const list = useLoadMoreList<SellAdminRow>(`${status}|${metal}|${from}|${to}|${q ?? ""}`, rowId);
  const orders = useGetDigitalMetalsSellOrdersQuery(
    {
      ...(status !== "ALL" ? { status } : {}),
      ...range,
      limit: 20,
      cursor: list.cursor,
      ...(q ? { q } : {}),
    },
    { skip: !ent.workspaceVisible },
  );
  const pendingCount = useGetDigitalMetalsSellOrdersQuery(
    { status: "PAYABLE_OPEN", limit: 50, ...range },
    { skip: !ent.workspaceVisible },
  );
  const summaryQuery = useGetDigitalMetalsSellOrdersSummaryQuery(range, { skip: !ent.workspaceVisible });
  const summary = summaryQuery.data;

  const merged = list.merge((orders.data?.items ?? []) as SellAdminRow[]);
  const rows = useMemo(() => {
    return q ? merged : filterSellRowsBySearch(merged, search);
  }, [merged, search, q]);
  const meta = orders.data?.meta;
  const toApprove = pendingCount.data?.items?.length ?? null;

  const columns: AdminColumn<SellAdminRow>[] = [
    {
      key: "customer",
      header: "Customer",
      primary: true,
      cell: (r) => <DmCustomerCell customer={r.customer} fallbackId={r.id} />,
      sortValue: (r) => r.customer?.name ?? "",
    },
    {
      key: "sale",
      header: "Sale",
      cell: (r) => (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <MetalPill metal={r.metal} />
            <span className="tabular-nums">{dmWeight(r.quantityUg)}</span>
          </div>
          {r.payoutMethod === "CASH" ? (
            <p className="text-xs font-medium text-[#5c4a4e]">Cash at counter</p>
          ) : r.bankDestination?.accountNumber || r.bankDestination?.accountLast4 ? (
            <div className="space-y-1">
              <DmAdminAccountNumber bank={r.bankDestination} size="sm" />
              <p className="max-w-[16rem] truncate text-xs font-medium text-[#5c4a4e]">
                {[r.bankDestination.bankName, r.bankDestination.ifsc].filter(Boolean).join(" · ") || "Bank payout"}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#9a8d90]">Bank payout — not linked</p>
          )}
        </div>
      ),
      sortValue: (r) => Number(r.quantityUg ?? 0),
    },
    {
      key: "when",
      header: "Requested",
      cell: (r) => (
        <div className="space-y-0.5 text-sm">
          <p className="text-[#3c2a2e]">{shortDateTime(r.createdAt)}</p>
          {r.status === "PENDING_APPROVAL" && r.approvalExpiresAt ? (
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
              <Clock3 className="size-3" aria-hidden /> Expires {timeAgo(r.approvalExpiresAt)}
            </p>
          ) : r.executedAt ? (
            <p className="text-xs text-[#9a8d90]">Executed {shortDateTime(r.executedAt)}</p>
          ) : null}
        </div>
      ),
      sortValue: (r) => r.createdAt ?? "",
      hideOnMobile: true,
    },
    {
      key: "status",
      header: "Payment",
      primary: true,
      cell: (r) => sellPaymentBadge(r),
      sortValue: (r) => r.status,
    },
    {
      key: "amount",
      header: "Customer gets",
      align: "right",
      cell: (r) => <span className="font-bold text-[#28161a]">{dmInr(r.settlementPaise)}</span>,
      sortValue: (r) => Number(r.settlementPaise ?? 0),
    },
  ];

  const views = SELL_STATUS_OPTIONS.map((o) => (o.value === "PAYABLE_OPEN" ? { ...o, count: toApprove } : o));
  const activeFilters = [
    ...(metal !== "ALL" ? [{ key: "metal", label: metal === "GOLD" ? "Gold" : "Silver", onClear: () => setMetal("ALL") }] : []),
    ...(from || to ? [{ key: "dates", label: `${from || "…"} → ${to || "…"}`, onClear: () => { setFrom(""); setTo(""); } }] : []),
    ...(search.trim() ? [{ key: "q", label: `“${search.trim()}”`, onClear: () => setSearch("") }] : []),
  ];

  return (
    <DmGate loading={ent.loading} visible={ent.workspaceVisible} message={ent.disabledMessage} title="Sell orders">
      <div className="space-y-6" data-testid="digital-metals-sells-list">
        <PageHeader
          eyebrow={DM_SECTION}
          icon={HandCoins}
          title="Sell orders"
          description="Confirmed sales are accepted automatically. Transfer the amount owed, then record payment here."
          actions={
            <>
              <Button variant="outline" asChild className="rounded-xl">
                <Link href="/digital-metals/bank-verification">Bank details to verify</Link>
              </Button>
              <Button asChild className="rounded-xl">
                <Link href="/digital-metals/payouts">Payouts</Link>
              </Button>
            </>
          }
        />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 xl:grid-cols-4">
          <StatCard icon={HandCoins} label="Sell orders placed" value={summary?.placedCount ?? "—"} loading={summaryQuery.isLoading} detail={`In ${periodLabel(from, to)}`} tone="cream" />
          <StatCard
            icon={IndianRupee}
            label="Settlement"
            value={summary?.settlement.amountDisplay ?? "—"}
            loading={summaryQuery.isLoading}
            detail="Accepted sales in this period"
            tone="gold"
          />
          <StatCard
            icon={Wallet}
            label="Payment pending"
            value={summary?.paymentPendingCount ?? "—"}
            loading={summaryQuery.isLoading}
            detail={summary?.paymentPending.amountDisplay ?? "Amount still owed"}
            tone={(summary?.paymentPendingCount ?? 0) > 0 ? "gold" : "wine"}
          />
          <StatCard
            icon={ShieldCheck}
            label="Paid"
            value={summary?.paid.amountDisplay ?? "—"}
            loading={summaryQuery.isLoading}
            detail={`${summary?.paidCount ?? 0} settled sales`}
            tone="green"
          />
        </div>
        {summaryQuery.isError ? (
          <Notice
            tone="amber"
            icon={AlertTriangle}
            action={
              <button type="button" onClick={() => void summaryQuery.refetch()} className="text-sm font-semibold underline underline-offset-2">
                Retry totals
              </button>
            }
          >
            Sell totals couldn&apos;t be refreshed. The list below still works.
          </Notice>
        ) : null}
        <ListPanel
          toolbar={
            <FilterBar
              quickViews={<QuickViews value={status} onChange={setStatus} options={views} ariaLabel="Sell status" />}
              search={
                <FilterSearch
                  value={search}
                  onChange={setSearch}
                  placeholder="Search order ID, customer or IFSC"
                  hint="Type 4+ characters to search all sell orders"
                />
              }
              filters={
                <>
                  <FilterSelect label="Metal" value={metal} onChange={setMetal} options={METAL_OPTIONS} />
                  <FilterDateRange label="Placed" from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
                </>
              }
              activeFilters={activeFilters}
              onClearAll={() => {
                setMetal("ALL");
                setFrom(defaultListRangeFrom());
                setTo(defaultListRangeTo());
                setSearch("");
              }}
              resultLabel={`${rows.length}${meta?.hasMore ? "+" : ""} sell orders`}
            />
          }
        >
          {orders.isError ? (
            <QueryError error={orders.error} onRetry={orders.refetch} />
          ) : (
            <AdminTable
              columns={columns}
              rows={rows}
              getRowId={rowId}
              rowHref={(r) => `/digital-metals/sells/${r.id}`}
              loading={orders.isLoading}
              fetching={orders.isFetching && !orders.isLoading}
              rowClassName={(r) => (r.status === "PENDING_APPROVAL" ? "bg-[#fffbf3]" : undefined)}
              caption="Customer sell orders"
              empty={
                <EmptyState
                  icon={HandCoins}
                  title={status === "PENDING_APPROVAL" ? "No previous requests" : "No sell orders match"}
                  detail={
                    status === "PENDING_APPROVAL"
                      ? "New confirmed sales appear under Payment pending. This view is for previous requests only."
                      : "Try another status or clear the search."
                  }
                />
              }
              footer={
                <LoadMoreFooter
                  shown={rows.length}
                  hasMore={meta?.hasMore}
                  loading={orders.isFetching}
                  noun="sell orders"
                  onLoadMore={() => list.loadMore(merged, meta?.nextCursor)}
                />
              }
            />
          )}
        </ListPanel>
      </div>
    </DmGate>
  );
}

function sellTimeline(o: SellAdminRow & { payable?: { status?: string }; payoutMethod?: string }): TimelineStep[] {
  const executed = Boolean(o.executedAt) || ["PAYABLE_OPEN", "SETTLED"].includes(o.status);
  const ended = ["CANCELLED", "EXPIRED"].includes(o.status);
  return [
    { key: "req", title: "Customer requested sale", time: shortDateTime(o.createdAt), state: "done" },
    { key: "conf", title: "Customer confirmed quote", time: o.confirmedAt ? shortDateTime(o.confirmedAt) : undefined, state: o.confirmedAt || executed ? "done" : "upcoming" },
    ended
      ? { key: "end", title: o.status === "EXPIRED" ? "Approval window expired" : "Cancelled", state: "failed" }
      : {
          key: "exec",
          title: "Sale executed · metal debited",
          time: o.executedAt ? shortDateTime(o.executedAt) : undefined,
          state: executed ? "done" : "current",
        },
    ...(ended
      ? []
      : [
          {
            key: "paid",
            title: o.payoutMethod === "CASH" ? "Cash payment recorded" : "Bank payment recorded",
            state: (o.paymentDisplayState?.key === "PAID" || o.payable?.status === "SETTLED" ? "done" : executed ? "current" : "upcoming") as TimelineStep["state"],
          },
        ]),
  ];
}

function sellPaymentBadge(o: {
  status?: string;
  paymentDisplayState?: { key?: string; label?: string } | null;
}) {
  const key = o.paymentDisplayState?.key;
  const label =
    o.paymentDisplayState?.label ??
    (key ? SELL_PAYMENT_DISPLAY[key] : undefined) ??
    (o.status === "PENDING_APPROVAL" ? SELL_PAYMENT_DISPLAY.AWAITING_ACCEPTANCE : undefined);
  if (!label) return <StatusBadge status={o.status} label={o.status === "PENDING_APPROVAL" ? "Previous request needs review" : undefined} />;
  const tone =
    key === "PAID"
      ? "green"
      : key === "PARTIALLY_PAID" || key === "UNPAID"
        ? "amber"
        : key === "PAYMENT_BEING_CHECKED"
          ? "blue"
          : undefined;
  return <StatusBadge status={o.status} label={label} tone={tone} />;
}

export function DigitalMetalsSellDetailPage({ orderId }: { orderId: string }) {
  const ent = useDigitalMetalsServerEntitlement();
  const brandName = useAdminProductName();
  const user = useAppSelector((s) => s.session.session?.user);
  const detail = useGetDigitalMetalsSellOrderQuery(orderId, { skip: !ent.workspaceVisible });
  const [approve, approveState] = useApproveDigitalMetalsSellOrderMutation();
  const [recordPayment, recordPaymentState] = useRecordDigitalMetalsSellPaymentMutation();
  const [executeAttestation, setExecuteAttestation] = useState(false);
  const [paymentAttestation, setPaymentAttestation] = useState(false);
  const [amountRupees, setAmountRupees] = useState("");
  const [settlementDate, setSettlementDate] = useState("");
  const [bankReference, setBankReference] = useState("");
  const [evidenceId, setEvidenceId] = useState("");

  if (ent.loading || detail.isLoading) return <PageSkeleton cards={2} />;
  if (detail.isError) return <QueryError error={detail.error} onRetry={detail.refetch} />;

  const o = detail.data as
    | (SellAdminRow & {
        version?: number;
        payoutMethod?: string;
        payable?: { outstandingPaise?: number; amountPaise?: number; status?: string };
        paymentDisplayState?: { key?: string; label?: string };
        permittedActions?: string[];
        sellSummary?: { sellRatePerGramPaise?: number | null };
        snapshot?: { rateSnapshot?: { sellRatePerGramPaise?: number } };
      })
    | undefined;
  if (!o?.id) {
    return (
      <div className="space-y-6">
        <PageHeader back={{ href: "/digital-metals/sells", label: "Sell orders" }} eyebrow={DM_SECTION} title={`Sell ${orderId}`} />
        <div className="rounded-[1.15rem] border border-[#e8dcd7] bg-white">
          <EmptyState title="Sell order not found" detail="It may have been removed, or the link is wrong." />
        </div>
      </div>
    );
  }

  const sellRate = o.sellSummary?.sellRatePerGramPaise ?? o.snapshot?.rateSnapshot?.sellRatePerGramPaise ?? null;
  const pending = o.status === "PENDING_APPROVAL";
  const canAccept = hasPermission(user, "digital-metals.sell.approve") && pending;
  const canRecord = hasPermission(user, "digital-metals.payout.record") && o.payoutMethod !== "CASH" && (o.permittedActions ?? []).includes("RECORD_PAYMENT");
  const outstandingPaise = Number(o.payable?.outstandingPaise ?? 0);

  const approvalCard = canAccept && pending ? (
    <Surface icon={ShieldCheck} title="Resolve previous request" description="This request predates automatic acceptance. Check its quote and bank before completing it." className="ring-1 ring-[#ecd3d9]">
      <div className="space-y-4 px-5 py-4">
        {o.approvalExpiresAt ? (
          <Notice tone="amber" icon={Clock3}>
            Approve before <strong>{shortDateTime(o.approvalExpiresAt)}</strong> ({timeAgo(o.approvalExpiresAt)}) or the quote expires.
          </Notice>
        ) : null}
        <label className="flex items-start gap-3 rounded-xl border border-[#efe5e1] bg-[#fcf9f8] p-3 text-sm leading-5 text-[#3c2a2e]">
          <Checkbox checked={executeAttestation} onCheckedChange={(v) => setExecuteAttestation(v === true)} className="mt-0.5" />
          <span>
            I confirm this sale matches the locked customer quote and I am authorised to debit metal from the customer wallet.
          </span>
        </label>
        <Button
          className="h-11 w-full rounded-xl text-[0.95rem]"
          disabled={approveState.isLoading || !executeAttestation}
          onClick={() => {
            void approve({ orderId, expectedVersion: o.version })
              .unwrap()
              .then(() => toast.success("Sale executed — metal debited."))
              .catch((err) => toastApiError(err));
          }}
        >
          Complete previous request · {dmInr(o.settlementPaise)}
        </Button>
      </div>
    </Surface>
  ) : null;

  const recordPaymentCard =
    canRecord && outstandingPaise > 0 ? (
      <Surface icon={Landmark} title="Record payment" description="Use after you send NEFT/IMPS/RTGS from your bank. Only the amount you enter is cleared.">
        <div className="space-y-4 px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-[#4f3d41]">Amount (₹)</span>
              <Input
                inputMode="decimal"
                placeholder={String((outstandingPaise / 100).toFixed(2))}
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                className="h-10 rounded-xl"
              />
              <span className="text-xs text-[#9a8d90]">Outstanding {dmInr(outstandingPaise)}</span>
            </label>
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-[#4f3d41]">Settlement date</span>
              <Input type="date" value={settlementDate} onChange={(e) => setSettlementDate(e.target.value)} className="h-10 rounded-xl" />
            </label>
            <label className="block space-y-1.5 text-sm sm:col-span-2">
              <span className="font-medium text-[#4f3d41]">Bank reference (UTR)</span>
              <Input value={bankReference} onChange={(e) => setBankReference(e.target.value)} className="h-10 rounded-xl" />
            </label>
            <label className="block space-y-1.5 text-sm sm:col-span-2">
              <span className="font-medium text-[#4f3d41]">Evidence upload ID</span>
              <Input value={evidenceId} onChange={(e) => setEvidenceId(e.target.value)} className="h-10 rounded-xl" />
            </label>
          </div>
          <label className="flex items-start gap-3 rounded-xl border border-[#efe5e1] bg-[#fcf9f8] p-3 text-sm leading-5 text-[#3c2a2e]">
            <Checkbox checked={paymentAttestation} onCheckedChange={(v) => setPaymentAttestation(v === true)} className="mt-0.5" />
            <span>I confirm this amount was transferred to the customer&apos;s bank account outside {brandName}.</span>
          </label>
          <Button
            className="h-11 w-full rounded-xl text-[0.95rem]"
            disabled={
              recordPaymentState.isLoading ||
              !paymentAttestation ||
              !settlementDate.trim() ||
              !bankReference.trim() ||
              !evidenceId.trim() ||
              !amountRupees.trim()
            }
            onClick={() => {
              let amountPaise: number;
              try {
                amountPaise = rupeesToPaise(amountRupees);
              } catch {
                toast.error("Enter a valid amount in rupees.");
                return;
              }
              if (amountPaise <= 0 || amountPaise > outstandingPaise) {
                toast.error("Amount must be between ₹0.01 and the outstanding balance.");
                return;
              }
              void recordPayment({
                orderId,
                expectedVersion: o.version ?? 1,
                amountPaise,
                settlementDate,
                bankReference: bankReference.trim(),
                evidenceUploadIds: [evidenceId.trim()],
                staffAttestation: true,
                idempotencyKey: newIdempotencyKey(),
              })
                .unwrap()
                .then(() => {
                  toast.success("Payment recorded.");
                  setAmountRupees("");
                  setBankReference("");
                  setEvidenceId("");
                  setPaymentAttestation(false);
                })
                .catch((err) => toastApiError(err));
            }}
          >
            Record payment
          </Button>
        </div>
      </Surface>
    ) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/digital-metals/sells", label: "Sell orders" }}
        eyebrow={DM_SECTION}
        title={o.customer?.name ? `${o.customer.name} is selling ${dmWeight(o.quantityUg)}` : "Sell order"}
        meta={
          <>
            {sellPaymentBadge(o)}
            <MetalPill metal={o.metal} />
            <IdChip>{orderId}</IdChip>
          </>
        }
        actions={
          o.customer?.id ? (
            <Button variant="outline" asChild className="rounded-xl">
              <Link href={`/customers/${o.customer.id}`}>
                <UserRound /> Customer profile
              </Link>
            </Button>
          ) : null
        }
      />
      <DetailLayout
        main={
          <>
            <Surface>
              <FactGrid>
                <Fact label="Quantity" value={dmWeight(o.quantityUg)} detail={o.metal === "SILVER" ? "Silver 999" : "Gold 24K 999"} />
                <Fact label="Customer gets" value={dmInr(o.settlementPaise)} detail="Net settlement" />
                <Fact label="Sell rate" value={sellRate != null ? formatInrPerGramFromPaise(sellRate) : "—"} detail="Locked at quote" />
                <Fact
                  label="Payable"
                  value={o.payable ? dmInr(o.payable.outstandingPaise ?? 0) : "—"}
                  detail={o.payable?.status ? `${o.payable.status.toLowerCase()} · outstanding` : "Opens after execution"}
                />
              </FactGrid>
            </Surface>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <DigitalMetalsSellCustomerPanel customer={o.customer} />
              <DigitalMetalsSellBankPanel bank={o.bankDestination} customerId={o.customer?.id} />
            </div>
            <DigitalMetalsSellQuotePanel
              metal={o.metal ?? null}
              finenessPpm={o.finenessPpm != null ? Number(o.finenessPpm) : null}
              quantityUg={o.quantityUg != null ? String(o.quantityUg) : null}
              settlementPaise={o.settlementPaise ?? null}
              sellRatePerGramPaise={sellRate}
            />
            {["PAYABLE_OPEN", "SETTLED"].includes(String(o.status ?? "")) ? (
              <AdminDigitalMetalsDocumentPanel title="Sale acknowledgement" docType="SELL_ACKNOWLEDGEMENT" subjectId={orderId} />
            ) : null}
          </>
        }
        aside={
          <>
            {approvalCard}
            {recordPaymentCard}
            {o.payoutMethod === "CASH" && outstandingPaise > 0 && hasPermission(user, "digital-metals.assisted.trade") ? (
              <Surface title="Cash payment pending" description="Hand the cash to the customer before recording it.">
                <div className="p-5"><SellCashPayoutButton row={o} /></div>
              </Surface>
            ) : null}
            <Surface title="Progress">
              <Timeline steps={sellTimeline(o)} />
            </Surface>
            {(o.permittedActions ?? []).includes("REVIEW_PAYOUT") ? (
              <Button asChild variant="outline" className="h-11 w-full rounded-xl">
                <Link href="/digital-metals/payouts">Review payout in queue</Link>
              </Button>
            ) : null}
          </>
        }
      />
    </div>
  );
}
