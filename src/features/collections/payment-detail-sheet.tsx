"use client";

import { Copy, Landmark, Receipt, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { StatusBadge } from "@/src/components/common/status-badge";
import { CustomerLink, EnrollmentLink } from "@/src/components/common/portal-entity-links";
import { PermissionGate } from "@/src/components/common/permission-gate";
import { EntityAuditTab } from "@/src/features/audit/entity-audit-tab";
import { ACTION } from "@/src/lib/action-permissions";
import { money } from "@/src/lib/format";
import { adaptPaymentList } from "@/src/store/api/contract-adapters";
import { useGetPaymentQuery } from "@/src/store/api/admin-api";
import type { Payment } from "@/src/types/domain";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9.5rem_1fr] gap-3 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  );
}

function CopyValue({ value, label }: { value: string | null | undefined; label: string }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      <span className="truncate font-mono text-[0.82rem]" title={value}>{value}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 shrink-0"
        aria-label={`Copy ${label}`}
        onClick={() => {
          void navigator.clipboard?.writeText(value);
          toast.success(`${label} copied`);
        }}
      >
        <Copy className="size-3.5" />
      </Button>
    </span>
  );
}

const SOURCE_LABEL: Record<string, string> = { STAFF: "Staff app", ADMIN: "Admin panel", PAYMENT_LINK: "Customer app or link" };

/** Collections row → full payment, including its PhonePe details and audit trail. */
export function PaymentDetailSheet({
  paymentId,
  onOpenChange,
}: {
  paymentId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const query = useGetPaymentQuery(paymentId ?? "", { skip: !paymentId });
  const payment: Payment | undefined = query.data ? adaptPaymentList(query.data)[0] : undefined;
  const gateway = payment?.gateway ?? null;

  return (
    <Sheet open={Boolean(paymentId)} onOpenChange={onOpenChange}>
      <SheetContent className="flex h-full w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <div className="border-b border-[#efe5e1] px-5 py-4 pr-12">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <Receipt className="size-5 text-[var(--wine)]" aria-hidden />
            {payment?.receiptNo ?? "Payment"}
          </SheetTitle>
          <SheetDescription>
            {payment ? `${payment.date} · ${payment.customer}` : "Loading payment…"}
          </SheetDescription>
        </div>
        <div className="flex-1 overflow-y-auto">
          {query.isLoading ? (
            <div className="p-5"><PageSkeleton cards={2} /></div>
          ) : query.isError || !payment ? (
            <div className="p-5"><QueryError error={query.error} onRetry={query.refetch} /></div>
          ) : (
            <div className="space-y-5 p-5">
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-2xl font-black tabular-nums">{money(payment.netAmount ?? payment.amount)}</p>
                <StatusBadge status={payment.status} />
              </div>
              {(payment.refundedAmount ?? 0) > 0 ? (
                <p className="-mt-3 text-sm text-muted-foreground">
                  Paid {money(payment.grossAmount ?? payment.amount)} · refunded {money(payment.refundedAmount ?? 0)}
                </p>
              ) : null}

              <section>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">Payment</h3>
                <dl className="divide-y divide-[#f3ebe8]">
                  <Row label="Customer">
                    <CustomerLink customerId={payment.customerId}>{payment.customer}</CustomerLink>
                  </Row>
                  <Row label="Enrollment">
                    <EnrollmentLink schemeId={payment.schemeId}>{payment.enrollmentNo || "—"}</EnrollmentLink>
                  </Row>
                  <Row label="Mode">{payment.mode.replaceAll("_", " ")}</Row>
                  <Row label="Branch">{payment.branch || "—"}</Row>
                  <Row label="Recorded by">{payment.staff || "—"}</Row>
                  <Row label="Source">{SOURCE_LABEL[payment.source] ?? "Customer app"}</Row>
                </dl>
              </section>

              {gateway ? (
                <section className="rounded-xl border border-[#eaded9] bg-[#fcfaf8] px-4 py-2">
                  <h3 className="flex items-center gap-2 pt-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    <Smartphone className="size-3.5" aria-hidden /> PhonePe
                  </h3>
                  <dl className="divide-y divide-[#efe5e1]">
                    <Row label="Account">
                      <span className="inline-flex items-center gap-1.5"><Landmark className="size-3.5 text-muted-foreground" aria-hidden />{gateway.accountLabel}</span>
                    </Row>
                    <Row label="Transaction ID"><CopyValue value={gateway.transactionId} label="Transaction ID" /></Row>
                    <Row label="Order ID"><CopyValue value={gateway.merchantOrderId} label="Order ID" /></Row>
                    <Row label="Paid with">{gateway.instrument ?? "—"}</Row>
                    {gateway.failureReason ? (
                      <Row label="Why it failed"><span className="text-[#a1243f]">{gateway.failureReason.label}</span></Row>
                    ) : null}
                  </dl>
                  <p className="pb-2 pt-1 text-xs text-muted-foreground">
                    Give the transaction ID to PhonePe support when checking this payment with them.
                  </p>
                </section>
              ) : null}

              <PermissionGate permission={ACTION.auditRead}>
                <EntityAuditTab entityType="payment" entityId={payment.id} />
              </PermissionGate>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
