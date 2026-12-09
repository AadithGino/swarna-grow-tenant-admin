"use client";
import { useMemo, useState } from "react";
import { Building2, ClipboardCopy, Pause, Play, Save, Settings2, Webhook } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormFieldError } from "@/src/components/common/form-field-error";
import { FieldLabel, Surface } from "@/src/components/common/page-parts";
import { apiOrigin } from "@/src/config/env";
import { handleFormApiError } from "@/src/lib/form-api-error";
import {
  emptyPhonePeIntegrationForm,
  livePlatformPhonePeIntegrationFieldErrors,
  phonePeIntegrationBodyForApi,
  phonePeWebhookUrl,
  platformPhonePeIntegrationFormReady,
  sanitizePhonePeClientVersionInput,
  validatePlatformPhonePeIntegrationForm,
  type PhonePeIntegrationEnvironment,
  type PlatformPhonePeIntegrationForm,
} from "@/src/lib/platform-phonepe-integration-form-validation";
import {
  useSaveBranchPaymentAccountMutation,
  useSetBranchPaymentAccountActiveMutation,
  useVerifyBranchPaymentAccountMutation,
} from "@/src/store/api/platform-api";
import type { BranchPaymentAccount, BranchPaymentAccountStatus, PlatformTenantDetail } from "@/src/types/platform";

const STATUS: Record<BranchPaymentAccountStatus, { label: string; className: string; help: string }> = {
  USES_MAIN: {
    label: "Uses main account",
    className: "border-stone-200 bg-stone-50 text-stone-700",
    help: "Online payments for this branch go to the main PhonePe account.",
  },
  NOT_VERIFIED: {
    label: "Saved, not verified",
    className: "border-amber-200 bg-amber-50 text-amber-800",
    help: "Verify the credentials. Until then this branch uses the main account.",
  },
  VERIFICATION_FAILED: {
    label: "Verification failed",
    className: "border-red-200 bg-red-50 text-red-700",
    help: "PhonePe rejected these credentials. This branch uses the main account until they are fixed.",
  },
  READY: {
    label: "Verified, switched off",
    className: "border-sky-200 bg-sky-50 text-sky-800",
    help: "Switch it on to send this branch's online payments to its own account.",
  },
  ACTIVE: {
    label: "Own account, on",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
    help: "New online payments for this branch settle to this branch's own bank account.",
  },
  PAUSED: {
    label: "Paused",
    className: "border-orange-200 bg-orange-50 text-orange-800",
    help: "New payments use the main account. Older payments on this account can still be checked and refunded.",
  },
};

function formatWhen(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN");
}

function AccountStatusPill({ status }: { status: BranchPaymentAccountStatus }) {
  const meta = STATUS[status] ?? STATUS.USES_MAIN;
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", meta.className)}>
      {meta.label}
    </span>
  );
}

/** Branch fields go to the branch endpoint, which does not take `provider`. */
function branchBodyForApi(form: PlatformPhonePeIntegrationForm): Record<string, unknown> {
  const { provider: _provider, ...body } = phonePeIntegrationBodyForApi(form);
  return body;
}

export function PlatformBranchPaymentAccountsCard({ tenant }: { tenant: PlatformTenantDetail }) {
  const accounts = tenant.integrations.branchPaymentAccounts ?? [];
  const [editing, setEditing] = useState<BranchPaymentAccount | null>(null);
  const [setActive, setActiveState] = useSetBranchPaymentAccountActiveMutation();
  const [verify, verifyState] = useVerifyBranchPaymentAccountMutation();
  const ownCount = accounts.filter((row) => row.status === "ACTIVE").length;

  const toggle = async (row: BranchPaymentAccount, active: boolean) => {
    try {
      await setActive({ tenantId: tenant.id, branchId: row.branchId, active }).unwrap();
      toast.success(active ? `${row.branchName} now takes payments into its own account` : `${row.branchName} paused; new payments use the main account`);
    } catch (err) {
      handleFormApiError(err, { fallback: "Could not change this branch's account" });
    }
  };

  const reverify = async (row: BranchPaymentAccount) => {
    try {
      await verify({ tenantId: tenant.id, branchId: row.branchId }).unwrap();
      toast.success("Branch PhonePe account verified");
    } catch (err) {
      handleFormApiError(err, { fallback: "Verification failed" });
    }
  };

  return (
    <Surface
      title="Branch payment accounts"
      description="Give a branch its own PhonePe merchant so its online payments settle to its own bank account"
      action={
        <span className="text-sm text-muted-foreground">
          {ownCount ? `${ownCount} of ${accounts.length} on own account` : "All branches use the main account"}
        </span>
      }
    >
      <div className="space-y-3 p-5">
        <p className="rounded-xl border bg-[#fbf7f4] p-4 text-sm text-muted-foreground">
          Branches without their own account keep using the main PhonePe account above. Scheme instalments and
          payment links follow the scheme&apos;s branch; online-store pickup orders and bookings follow the pickup
          branch. Home delivery and Digital Gold always use the main account.
        </p>
        {accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">This jeweller has no branches yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {accounts.map((row) => (
              <li key={row.branchId} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted">
                    <Building2 className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {row.branchName}
                      <span className="text-xs text-muted-foreground">{row.branchCode}</span>
                      <AccountStatusPill status={row.status} />
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {row.clientIdMasked
                        ? `${row.clientIdMasked} · ${row.environment === "SANDBOX" ? "Sandbox" : "Production"} · verified ${formatWhen(row.lastVerifiedAt)}`
                        : STATUS[row.status]?.help}
                    </p>
                    {row.clientIdMasked && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {STATUS[row.status]?.help}
                        {row.previousAccounts > 0 ? ` ${row.previousAccounts} earlier merchant${row.previousAccounts > 1 ? "s" : ""} kept for older payments.` : ""}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  {(row.status === "NOT_VERIFIED" || row.status === "VERIFICATION_FAILED") && (
                    <Button variant="outline" size="sm" disabled={verifyState.isLoading} onClick={() => reverify(row)}>
                      <Webhook />
                      Verify
                    </Button>
                  )}
                  {(row.status === "READY" || row.status === "PAUSED") && (
                    <Button size="sm" disabled={setActiveState.isLoading} onClick={() => toggle(row, true)}>
                      <Play />
                      Switch on
                    </Button>
                  )}
                  {row.status === "ACTIVE" && (
                    <Button variant="outline" size="sm" disabled={setActiveState.isLoading} onClick={() => toggle(row, false)}>
                      <Pause />
                      Pause
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setEditing(row)}>
                    <Settings2 />
                    {row.status === "USES_MAIN" ? "Add account" : "Edit"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && (
        <BranchAccountDialog
          tenantId={tenant.id}
          account={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Surface>
  );
}

function BranchAccountDialog({
  tenantId,
  account,
  onClose,
}: {
  tenantId: string;
  account: BranchPaymentAccount;
  onClose: () => void;
}) {
  const [save, saveState] = useSaveBranchPaymentAccountMutation();
  const initialEnv: PhonePeIntegrationEnvironment = account.environment === "SANDBOX" ? "SANDBOX" : "PRODUCTION";
  const [form, setForm] = useState<PlatformPhonePeIntegrationForm>(() => emptyPhonePeIntegrationForm(initialEnv));
  const [touched, setTouched] = useState<Partial<Record<keyof PlatformPhonePeIntegrationForm, boolean>>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const liveErrors = useMemo(() => livePlatformPhonePeIntegrationFieldErrors(form, touched), [form, touched]);
  const webhookUrl = phonePeWebhookUrl(apiOrigin(), tenantId);
  const error = (field: keyof PlatformPhonePeIntegrationForm) => fieldErrors[field] ?? liveErrors[field];
  const setField = <K extends keyof PlatformPhonePeIntegrationForm>(key: K, value: PlatformPhonePeIntegrationForm[K]) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const submit = async () => {
    setTouched({ clientId: true, clientSecret: true, clientVersion: true, webhookUsername: true, webhookPassword: true, environment: true });
    const clientErrors = validatePlatformPhonePeIntegrationForm(form);
    if (Object.keys(clientErrors).length) {
      setFieldErrors(clientErrors);
      toast.error("Fix the highlighted fields.");
      return;
    }
    try {
      const result = await save({ tenantId, branchId: account.branchId, body: branchBodyForApi(form) }).unwrap();
      if (result.verification && !result.verification.verified) {
        toast.error(result.verification.message ?? "Saved, but PhonePe rejected these credentials. This branch keeps using the main account.");
      } else if (result.status === "ACTIVE") {
        toast.success("Saved and verified. This branch still takes payments into its own account.");
      } else {
        toast.success("Saved and verified. Switch it on when you're ready.");
      }
      onClose();
    } catch (err) {
      handleFormApiError(err, { setFieldErrors, fallback: "Could not save this branch's PhonePe account" });
    }
  };

  const input = (field: keyof PlatformPhonePeIntegrationForm) => cn(error(field) && "border-red-600");

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{account.branchName}: PhonePe account</DialogTitle>
          <DialogDescription>
            {account.clientIdMasked
              ? `Current: ${account.clientIdMasked}. Same client ID updates this account; a different client ID adds a new merchant and keeps the old one for earlier payments.`
              : "Credentials from this branch's own PhonePe merchant dashboard. They are checked with PhonePe when you save."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-xl border border-dashed bg-muted/20 p-3 text-sm">
            <p className="font-medium">Webhook URL for this merchant</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="break-all rounded bg-background px-2 py-1 text-xs">{webhookUrl}</code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(webhookUrl);
                    toast.success("Webhook URL copied");
                  } catch {
                    toast.error("Could not copy webhook URL");
                  }
                }}
              >
                <ClipboardCopy className="size-4" />
                Copy
              </Button>
            </div>
            <p className="mt-2 text-muted-foreground">
              The same URL as the main account. In this merchant&apos;s PhonePe dashboard, set the webhook username and
              password you enter below.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel>Client ID *</FieldLabel>
              <Input value={form.clientId} onChange={(e) => setField("clientId", e.target.value)} className={input("clientId")} aria-invalid={Boolean(error("clientId"))} />
              <FormFieldError message={error("clientId")} />
            </div>
            <div>
              <FieldLabel>Client secret *</FieldLabel>
              <Input type="password" autoComplete="off" value={form.clientSecret} onChange={(e) => setField("clientSecret", e.target.value)} className={input("clientSecret")} aria-invalid={Boolean(error("clientSecret"))} />
              <FormFieldError message={error("clientSecret")} />
            </div>
            <div>
              <FieldLabel>Client version *</FieldLabel>
              <Input inputMode="numeric" value={String(form.clientVersion)} onChange={(e) => setField("clientVersion", sanitizePhonePeClientVersionInput(e.target.value))} className={input("clientVersion")} aria-invalid={Boolean(error("clientVersion"))} />
              <FormFieldError message={error("clientVersion")} />
            </div>
            <div>
              <FieldLabel>Environment</FieldLabel>
              <Select value={form.environment} onValueChange={(v) => setField("environment", v as PhonePeIntegrationEnvironment)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PRODUCTION">Production</SelectItem>
                  <SelectItem value="SANDBOX">Sandbox</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <FieldLabel>Webhook username *</FieldLabel>
              <Input value={form.webhookUsername} onChange={(e) => setField("webhookUsername", e.target.value)} className={input("webhookUsername")} aria-invalid={Boolean(error("webhookUsername"))} />
              <FormFieldError message={error("webhookUsername")} />
            </div>
            <div>
              <FieldLabel>Webhook password *</FieldLabel>
              <Input type="password" autoComplete="off" value={form.webhookPassword} onChange={(e) => setField("webhookPassword", e.target.value)} className={input("webhookPassword")} aria-invalid={Boolean(error("webhookPassword"))} />
              <FormFieldError message={error("webhookPassword")} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Secrets are write-only and encrypted. Enter every field each time you save.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={saveState.isLoading || !platformPhonePeIntegrationFormReady(form)} onClick={submit}>
            <Save />
            {saveState.isLoading ? "Checking with PhonePe…" : "Save and verify"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
