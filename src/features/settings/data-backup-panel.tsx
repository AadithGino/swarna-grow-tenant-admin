"use client";
import { useEffect, useMemo, useState } from "react";
import { DatabaseBackup, Download, LinkIcon, Mail, Plus, Save, Send, Trash2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FieldLabel, Surface } from "@/src/components/common/page-parts";
import { FormFieldError } from "@/src/components/common/form-field-error";
import { PermissionGate } from "@/src/components/common/permission-gate";
import { ACTION } from "@/src/lib/action-permissions";
import { handleFormApiError } from "@/src/lib/form-api-error";
import {
  useDownloadDataBackupMutation,
  useGetDataBackupQuery,
  useRevokeDataBackupLinkMutation,
  useRunDataBackupNowMutation,
  useSaveDataBackupMutation,
} from "@/src/store/api/admin-api";
import type { DataBackupFrequency, DataBackupRetentionTier, DataBackupRun } from "@/src/types/data-backup";

const MAX_RECIPIENTS = 5;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FREQUENCY_LABEL: Record<DataBackupFrequency, string> = {
  DAILY: "Daily, every day at 5:00 AM",
  WEEKLY: "Weekly, Mondays at 5:00 AM",
  MONTHLY: "Monthly, on the 1st at 5:00 AM",
};

const STATUS: Record<DataBackupRun["status"], { label: string; className: string }> = {
  QUEUED: { label: "Queued", className: "border-stone-200 bg-stone-50 text-stone-700" },
  BUILDING: { label: "Preparing", className: "border-sky-200 bg-sky-50 text-sky-800" },
  READY: { label: "Retrying email", className: "border-amber-200 bg-amber-50 text-amber-800" },
  SENT: { label: "Emailed", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  FAILED: { label: "Failed", className: "border-red-200 bg-red-50 text-red-700" },
};

export function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const KEEP_LABEL: Record<DataBackupRetentionTier, string> = {
  DAILY: "Daily copy",
  WEEKLY: "Weekly copy",
  MONTHLY: "Monthly copy",
  MANUAL: "On-request copy",
};

function formatDay(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
}

function formatWhen(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
}

/** Normalises and checks the address list the way the server does. */
export function validateRecipients(list: string[], enabled: boolean): { recipients: string[]; errors: Record<number, string>; formError?: string } {
  const errors: Record<number, string> = {};
  const seen = new Set<string>();
  const recipients: string[] = [];
  list.forEach((raw, index) => {
    const value = raw.trim().toLowerCase();
    if (!value) return;
    if (!EMAIL.test(value)) errors[index] = "Enter a valid email address";
    else if (!seen.has(value)) {
      seen.add(value);
      recipients.push(value);
    }
  });
  const formError = enabled && recipients.length === 0 ? "Add at least one email address to switch backups on." : undefined;
  return { recipients, errors, formError };
}

export function DataBackupPanel() {
  const { data, isLoading, isError, refetch } = useGetDataBackupQuery();
  const [save, saveState] = useSaveDataBackupMutation();
  const [runNow, runState] = useRunDataBackupNowMutation();
  const [download] = useDownloadDataBackupMutation();
  const [revoke, revokeState] = useRevokeDataBackupLinkMutation();
  const [enabled, setEnabled] = useState(false);
  const [frequency, setFrequency] = useState<DataBackupFrequency>("DAILY");
  const [emails, setEmails] = useState<string[]>([""]);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!data) return;
    setEnabled(data.settings.enabled);
    setFrequency(data.settings.frequency);
    setEmails(data.settings.recipients.length ? data.settings.recipients : [""]);
  }, [data]);

  const check = useMemo(() => validateRecipients(emails, enabled), [emails, enabled]);
  const hasErrors = Object.keys(check.errors).length > 0 || Boolean(check.formError);
  const savedRecipients = data?.settings.recipients ?? [];

  const onSave = async () => {
    setTouched(true);
    if (hasErrors) {
      toast.error("Fix the highlighted fields.");
      return;
    }
    try {
      await save({ enabled, frequency, recipients: check.recipients }).unwrap();
      toast.success(enabled ? `Backups switched on: ${FREQUENCY_LABEL[frequency].toLowerCase()}` : "Backups switched off");
    } catch (err) {
      handleFormApiError(err, { fallback: "Could not save backup settings" });
    }
  };

  const onRunNow = async () => {
    try {
      await runNow().unwrap();
      toast.success("Backup started. It will be emailed in a few minutes.");
      void refetch();
    } catch (err) {
      handleFormApiError(err, { fallback: "Could not start a backup" });
    }
  };

  const onDownload = async (run: DataBackupRun) => {
    try {
      const result = await download(run.id).unwrap();
      window.location.assign(result.url);
    } catch (err) {
      handleFormApiError(err, { fallback: "Could not download this backup" });
    }
  };

  const onRevoke = async (run: DataBackupRun) => {
    try {
      await revoke(run.id).unwrap();
      toast.success("Email link turned off. You can still download this backup here.");
    } catch (err) {
      handleFormApiError(err, { fallback: "Could not turn off the link" });
    }
  };

  if (isLoading) return <Surface title="Data backup"><p className="p-5 text-sm text-muted-foreground">Loading…</p></Surface>;
  if (isError || !data) return <Surface title="Data backup"><p className="p-5 text-sm text-red-700">Could not load backup settings.</p></Surface>;

  return (
    <div className="grid gap-5">
      <Surface
        title="Data backup"
        description="A copy of all your data (Excel and JSON, in one zip), emailed as a download link"
      >
        <div className="space-y-5 p-5">
          {!data.emailReady && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Backup emails are not set up on the server yet. Settings are saved, but nothing will be sent until email is configured.
            </p>
          )}
          <div className="flex items-start justify-between gap-4 rounded-xl border p-4">
            <div>
              <p className="font-medium">Email backups</p>
              <p className="text-sm text-muted-foreground">{data.schedule}</p>
            </div>
            <PermissionGate permission={ACTION.tenantSettingsWrite} fallback={<span className="text-sm">{enabled ? "On" : "Off"}</span>}>
              <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Email backups" />
            </PermissionGate>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <FieldLabel>How often</FieldLabel>
              <Select value={frequency} onValueChange={(value) => setFrequency(value as DataBackupFrequency)}>
                <SelectTrigger aria-label="How often"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(FREQUENCY_LABEL) as DataBackupFrequency[]).map((key) => (
                    <SelectItem key={key} value={key}>{FREQUENCY_LABEL[key]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <FieldLabel>Send to (up to {MAX_RECIPIENTS})</FieldLabel>
              <div className="space-y-2">
                {emails.map((value, index) => (
                  <div key={index}>
                    <div className="flex gap-2">
                      <Input
                        type="email"
                        inputMode="email"
                        placeholder="owner@yourshop.in"
                        aria-label={`Email ${index + 1}`}
                        value={value}
                        onChange={(event) => setEmails((prev) => prev.map((item, i) => (i === index ? event.target.value : item)))}
                        onBlur={() => setTouched(true)}
                        className={cn(touched && check.errors[index] && "border-red-600")}
                      />
                      {emails.length > 1 && (
                        <Button variant="outline" size="icon" aria-label={`Remove email ${index + 1}`} onClick={() => setEmails((prev) => prev.filter((_, i) => i !== index))}>
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                    <FormFieldError message={touched ? check.errors[index] : undefined} />
                  </div>
                ))}
                {emails.length < MAX_RECIPIENTS && (
                  <Button variant="ghost" size="sm" onClick={() => setEmails((prev) => [...prev, ""])}>
                    <Plus />
                    Add email
                  </Button>
                )}
                <FormFieldError message={touched ? check.formError : undefined} />
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-[#fbf7f4] p-4 text-sm text-muted-foreground">
            <p>
              Each email has a link to a download page for that backup. The link keeps working until you turn it
              off below. The file holds your customers&apos; details, so send it only to people you trust.
            </p>
          </div>

          <PermissionGate permission={ACTION.tenantSettingsWrite}>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={runState.isLoading || savedRecipients.length === 0} onClick={() => void onRunNow()}>
                <Send />
                Send a backup now
              </Button>
              <Button disabled={saveState.isLoading} onClick={() => void onSave()}>
                <Save />
                Save backup settings
              </Button>
            </div>
          </PermissionGate>
        </div>
      </Surface>

      <Surface title="Recent backups" description="Daily backups are kept 7 days, Monday ones 5 weeks, 1st-of-month ones 12 months, and on-request ones 30 days">
        {data.runs.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No backups yet.</p>
        ) : (
          <ul className="divide-y">
            {data.runs.map((run) => (
              <li key={run.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted"><DatabaseBackup className="size-4" /></span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      {new Date(`${run.businessDate}T00:00:00+05:30`).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                      <span className="text-xs font-normal text-muted-foreground">{run.trigger === "MANUAL" ? "Sent on request" : FREQUENCY_LABEL[run.frequency ?? "DAILY"].split(",")[0]}</span>
                      <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium", STATUS[run.status].className)}>{STATUS[run.status].label}</span>
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {formatBytes(run.sizeBytes)}
                      {run.rowCounts ? ` · ${run.rowCounts.customers ?? 0} customers · ${run.rowCounts.payments ?? 0} payments` : ""}
                      {run.removedAt
                        ? ` · Removed ${formatDay(run.removedAt)}`
                        : run.keptUntil
                          ? ` · ${run.retentionTier ? `${KEEP_LABEL[run.retentionTier]}, kept` : "Kept"} until ${formatDay(run.keptUntil)}`
                          : ""}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      <Mail className="size-3" />
                      {run.recipients.join(", ") || "—"}
                      {run.status === "SENT" && (
                        <>
                          {" · "}
                          <LinkIcon className="size-3" />
                          {run.linkActive
                            ? `Link on · downloaded ${run.downloadCount} time${run.downloadCount === 1 ? "" : "s"}`
                            : run.removedAt && !run.linkRevokedAt
                              ? `Link ended with the file · downloaded ${run.downloadCount} time${run.downloadCount === 1 ? "" : "s"}`
                              : `Link turned off ${formatWhen(run.linkRevokedAt)}`}
                          {run.lastDownloadedAt ? ` · last ${formatWhen(run.lastDownloadedAt)}` : ""}
                        </>
                      )}
                    </p>
                    {run.errorMessage && <p className="mt-1 text-xs text-red-700">{run.errorMessage}</p>}
                  </div>
                </div>
                <PermissionGate permission={ACTION.tenantSettingsWrite}>
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    {run.downloadable && (
                      <Button variant="outline" size="sm" onClick={() => void onDownload(run)}>
                        <Download />
                        Download
                      </Button>
                    )}
                    {run.linkActive && (
                      <Button variant="outline" size="sm" disabled={revokeState.isLoading} onClick={() => void onRevoke(run)}>
                        <Unlink />
                        Turn off link
                      </Button>
                    )}
                  </div>
                </PermissionGate>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </div>
  );
}
