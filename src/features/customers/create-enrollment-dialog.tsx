"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ActionDialog } from "@/src/components/common/action-dialog";
import { EnrolFrequencyControl } from "@/src/components/common/enrol-frequency-control";
import type { CollectionFrequency } from "@/src/types/collection";
import { EnrolAmountControl } from "@/src/components/common/enrol-amount-control";
import { EnrolFirstInstallmentControl } from "@/src/components/common/enrol-first-installment-control";
import { EnrolFormShell } from "@/src/components/common/enrol-form-shell";
import { FormFieldError } from "@/src/components/common/form-field-error";
import { FieldLabel } from "@/src/components/common/page-parts";
import { PageSkeleton } from "@/src/components/common/query-state";
import { idempotencyKey, money } from "@/src/lib/format";
import { PermissionGate } from "@/src/components/common/permission-gate";
import { ACTION } from "@/src/lib/action-permissions";
import { hasCapability } from "@/src/lib/permissions";
import {
  defaultAmountForPlan,
  resolvedFirstInstallmentMode,
} from "@/src/lib/enrol-plan-rules";
import {
  enrolSubmitReady,
  liveEnrolAmountError,
  validateEnrolAmount,
  validateEnrolPlanId,
} from "@/src/lib/enrol-form-validation";
import { handleFormApiError } from "@/src/lib/form-api-error";
import { useDebouncedValue } from "@/src/hooks/use-debounced-value";
import {
  useCreateEnrollmentMutation,
  useCreatePaymentLinkMutation,
  useGetPlansQuery,
  useValidateEnrolmentMutation,
} from "@/src/store/api/admin-api";
import { useAppSelector } from "@/src/store/hooks";
import type { Customer, SchemePlan } from "@/src/types/domain";
import { cn } from "@/lib/utils";

function mergeFieldMessage(
  apiOrSubmit: string | undefined,
  live: string | undefined,
): string | undefined {
  return apiOrSubmit ?? live;
}

function CreateEnrollmentDialogInner({
  customer,
  trigger,
  open,
  onOpenChange,
}: {
  customer: Customer;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const caps = useAppSelector((s) => s.session.session?.capabilities);
  const plansQuery = useGetPlansQuery();
  const activePlans = useMemo(
    () =>
      (plansQuery.data?.items ?? []).filter((x: SchemePlan) => {
        if (x.status !== "ACTIVE") return false;
        if (
          x.paymentPattern === "FLEXIBLE_AVERAGE" &&
          !hasCapability(caps, "flexibleScheme")
        ) {
          return false;
        }
        if (
          x.valueBasis === "GOLD_WEIGHT" &&
          !hasCapability(caps, "goldWeightScheme")
        ) {
          return false;
        }
        return true;
      }),
    [plansQuery.data, caps],
  );
  const onlinePayments = caps?.onlinePayments !== false;
  const [createEnrollment] = useCreateEnrollmentMutation();
  const [createPaymentLink] = useCreatePaymentLinkMutation();
  const [form, setForm] = useState({
    planId: "",
    collectionFrequency: undefined as CollectionFrequency | undefined,
    amount: 0,
    firstInstallmentMode: "COLLECT_NOW" as "COLLECT_NOW" | "START_NEXT_CYCLE",
    firstInstallmentAction: "RECORD_MANUAL_PAYMENT" as
      | "RECORD_MANUAL_PAYMENT"
      | "CREATE_PAYMENT_LINK",
    paymentMode: "CASH" as "CASH" | "CARD" | "UPI" | "BANK_TRANSFER",
    paymentReference: "",
    paymentRemarks: "",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [planTouched, setPlanTouched] = useState(false);
  const [amountTouched, setAmountTouched] = useState(false);

  const selectedPlan = activePlans.find(
    (x: SchemePlan) => x.id === form.planId,
  );
  const effectiveFirstMode = resolvedFirstInstallmentMode(
    selectedPlan,
    form.firstInstallmentMode,
  );
  const debouncedAmount = useDebouncedValue(form.amount, 350);
  const [validateEnrolment, validateState] = useValidateEnrolmentMutation();

  useEffect(() => {
    if (!open || !selectedPlan || !form.planId) return;
    void validateEnrolment({
      customerId: customer.id,
      planId: form.planId,
      collectionFrequency: form.collectionFrequency,
      amount: debouncedAmount,
      firstInstallmentMode: effectiveFirstMode,
    });
  }, [
    open,
    customer.id,
    debouncedAmount,
    form.collectionFrequency,
    effectiveFirstMode,
    form.planId,
    selectedPlan,
    validateEnrolment,
  ]);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setForm({
        planId: "",
        collectionFrequency: undefined,
        amount: 0,
        firstInstallmentMode: "COLLECT_NOW",
        firstInstallmentAction: "RECORD_MANUAL_PAYMENT",
        paymentMode: "CASH",
        paymentReference: "",
        paymentRemarks: "",
      });
      setFieldErrors({});
      setPlanTouched(false);
      setAmountTouched(false);
    }
    onOpenChange?.(next);
  };

  const blockers = validateState.data?.blockers ?? [];

  const displayPlanError = () =>
    mergeFieldMessage(
      fieldErrors.planId,
      planTouched ? validateEnrolPlanId(form.planId) : undefined,
    );

  const displayAmountError = () =>
    mergeFieldMessage(
      fieldErrors.amount,
      amountTouched || form.amount > 0
        ? liveEnrolAmountError(selectedPlan, form.amount)
        : undefined,
    );

  const submitDisabled = !enrolSubmitReady({
    planId: form.planId,
    plan: selectedPlan,
    amount: debouncedAmount,
    apiBlockers: blockers,
    validateLoading: validateState.isLoading,
    plansLoading: plansQuery.isLoading,
  });

  return (
    <ActionDialog
      trigger={trigger}
      open={open}
      onOpenChange={handleOpenChange}
      className="max-h-[min(90vh,880px)] w-[calc(100vw-1.5rem)] sm:max-w-[920px]"
      tourId="enrol"
      title="Create enrollment"
      description={`Enrol ${customer.name} (${customer.customerNo}) into a scheme plan.`}
      actionLabel="Confirm enrolment"
      submitDisabled={submitDisabled}
      suppressDefaultErrorToast
      onError={(err) => {
        handleFormApiError(err, {
          setFieldErrors,
          fieldAliases: {
            installmentAmountPaise: "amount",
            planId: "planId",
          },
          fallback: "Could not create enrollment",
        });
      }}
      onSubmit={async () => {
        setPlanTouched(true);
        setAmountTouched(true);
        const clientErrors: Record<string, string> = {};
        const planErr = validateEnrolPlanId(form.planId);
        if (planErr) clientErrors.planId = planErr;
        const amountErr = validateEnrolAmount(selectedPlan, debouncedAmount);
        if (amountErr) clientErrors.amount = amountErr;
        if (selectedPlan?.collectionRules && !form.collectionFrequency) {
          toast.error("Choose a collection frequency.");
          return false;
        }
        if (Object.keys(clientErrors).length) {
          setFieldErrors(clientErrors);
          toast.error("Fix the highlighted fields.");
          return false;
        }
        if (blockers.length) {
          toast.error(blockers[0]?.message ?? "Enrolment is blocked.");
          return false;
        }
        if (!selectedPlan) return false;

        const row = await createEnrollment({
          customerId: customer.id,
          planId: form.planId,
          collectionFrequency: form.collectionFrequency,
          amount: debouncedAmount,
          firstInstallmentMode: effectiveFirstMode,
          firstInstallmentAction: form.firstInstallmentAction,
          ...(effectiveFirstMode === "COLLECT_NOW" &&
          form.firstInstallmentAction === "RECORD_MANUAL_PAYMENT"
            ? {
                payment: {
                  ...(selectedPlan?.collectionRules ? {} : { amountPaise: Math.round(debouncedAmount * 100) }),
                  mode: form.paymentMode,
                  ...(form.paymentReference.trim()
                    ? { reference: form.paymentReference.trim() }
                    : {}),
                  ...(form.paymentRemarks.trim()
                    ? { remarks: form.paymentRemarks.trim() }
                    : {}),
                },
              }
            : {}),
        }).unwrap();
        if (
          effectiveFirstMode === "COLLECT_NOW" &&
          form.firstInstallmentAction === "CREATE_PAYMENT_LINK"
        ) {
          const link = await createPaymentLink({
            schemeId: row.id,
            amount: selectedPlan.collectionRules ? row.installment : debouncedAmount,
            expectedPositionVersion: row.positionVersion,
            idempotencyKey: idempotencyKey(),
          }).unwrap();
          await navigator.clipboard?.writeText(link.url).catch(() => undefined);
          toast.success("Enrollment created and payment link copied");
        } else {
          toast.success(`${row.enrollmentNo} created`);
        }
        router.push(`/enrollments/${row.id}`);
      }}
    >
      {plansQuery.isLoading ? (
        <PageSkeleton />
      ) : activePlans.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No active scheme plans are available for enrolment.
        </p>
      ) : (
        <EnrolFormShell
          validation={validateState.data}
          loading={validateState.isLoading}
        >
          <div className="rounded-2xl border border-[#e8dcd8] bg-[#faf7f5] p-4">
            <p className="font-semibold text-[var(--sidebar)]">{customer.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {customer.phone} · {customer.branch} · {customer.activeSchemes}{" "}
              active scheme{customer.activeSchemes === 1 ? "" : "s"}
            </p>
          </div>
          <div>
            <FieldLabel>Scheme plan</FieldLabel>
            <Select
              value={form.planId}
              onValueChange={(value) => {
                const plan = activePlans.find((x: SchemePlan) => x.id === value);
                if (!plan) return;
                setForm({
                  ...form,
                  planId: value,
                collectionFrequency: undefined,
                  amount: defaultAmountForPlan(plan),
                  firstInstallmentMode:
                    plan.firstInstallmentModeDefault ?? "COLLECT_NOW",
                });
                setPlanTouched(true);
                setFieldErrors((prev) => {
                  const next = { ...prev };
                  delete next.planId;
                  delete next.amount;
                  return next;
                });
              }}
            >
              <SelectTrigger
                className={cn(
                  "h-11 w-full rounded-xl bg-[#faf7f5]",
                  displayPlanError() && "border-red-600",
                )}
                aria-invalid={Boolean(displayPlanError())}
                onBlur={() => setPlanTouched(true)}
              >
                <SelectValue placeholder="Choose a plan" />
              </SelectTrigger>
              <SelectContent>
                {activePlans.map((x: SchemePlan) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name} · {x.tenure} months
                    {x.amountMode === "JEWELLER_FIXED"
                      ? ` · ${money(x.amount)}`
                      : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormFieldError message={displayPlanError()} />
          </div>
          {selectedPlan?.collectionRules && <EnrolFrequencyControl
            frequencies={selectedPlan.collectionRules.frequencies}
            triggerClassName="h-11 rounded-xl bg-[#faf7f5]"
            value={form.collectionFrequency}
            onChange={(collectionFrequency) => setForm({ ...form, collectionFrequency })}
          />}
          <EnrolAmountControl
            plan={selectedPlan}
            label={selectedPlan?.oneTimeRules ? "One-time payment" : selectedPlan?.collectionRules?.amountBasis === "TOTAL_TARGET" ? "Total collection target" : undefined}
            amount={form.amount}
            invalid={Boolean(displayAmountError())}
            onAmountChange={(amount) => {
              setForm({ ...form, amount: amount ?? 0 });
              setAmountTouched(true);
              setFieldErrors((prev) => {
                const next = { ...prev };
                delete next.amount;
                return next;
              });
            }}
          />
          <FormFieldError message={displayAmountError()} />
          {selectedPlan?.paymentPattern === "FIXED_DATE" ? (
            <EnrolFirstInstallmentControl
              plan={selectedPlan}
              value={form.firstInstallmentMode}
              onChange={(firstInstallmentMode) =>
                setForm({ ...form, firstInstallmentMode })
              }
            />
          ) : null}
          {effectiveFirstMode === "COLLECT_NOW" ? (
            <div>
              <FieldLabel>First payment at enrolment</FieldLabel>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ["RECORD_MANUAL_PAYMENT", "Record manual payment now"] as const,
                    ...(onlinePayments
                      ? ([["CREATE_PAYMENT_LINK", "Create online payment link only"]] as const)
                      : []),
                  ] satisfies ReadonlyArray<readonly [string, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={cn(
                      "rounded-xl border p-3 text-left text-sm transition-colors",
                      form.firstInstallmentAction === value
                        ? "border-[var(--wine)] bg-[#fff5f7]"
                        : "border-[#e3d5d0] hover:border-[#9f6673]",
                    )}
                    onClick={() =>
                      setForm({ ...form, firstInstallmentAction: value })
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
              {form.firstInstallmentAction === "RECORD_MANUAL_PAYMENT" ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <div>
                    <FieldLabel>Payment mode</FieldLabel>
                    <Select
                      value={form.paymentMode}
                      onValueChange={(paymentMode) =>
                        setForm({
                          ...form,
                          paymentMode: paymentMode as typeof form.paymentMode,
                        })
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(["CASH", "UPI", "CARD", "BANK_TRANSFER"] as const).map(
                          (mode) => (
                            <SelectItem key={mode} value={mode}>
                              {mode.replaceAll("_", " ")}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel>Reference (optional)</FieldLabel>
                    <Input
                      maxLength={160}
                      value={form.paymentReference}
                      onChange={(event) =>
                        setForm({ ...form, paymentReference: event.target.value })
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel>Remarks (optional)</FieldLabel>
                    <Input
                      maxLength={500}
                      value={form.paymentRemarks}
                      onChange={(event) =>
                        setForm({ ...form, paymentRemarks: event.target.value })
                      }
                    />
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">
                  The enrollment stays pending until the customer completes the
                  30-minute payment link.
                </p>
              )}
            </div>
          ) : null}
        </EnrolFormShell>
      )}
    </ActionDialog>
  );
}

export function CreateEnrollmentDialog(
  props: Parameters<typeof CreateEnrollmentDialogInner>[0],
) {
  return (
    <PermissionGate permission={ACTION.schemeEnrol} fallback={null}>
      <CreateEnrollmentDialogInner {...props} />
    </PermissionGate>
  );
}
