"use client";

import { useEffect, useMemo, useState } from "react";
import { ClipboardCopy, Eye, ExternalLink, FileCode2, FileText, RotateCcw, Save, Scale } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Surface } from "@/src/components/common/page-parts";
import { QueryError } from "@/src/components/common/query-state";
import { legalPreviewDocument } from "@/src/features/legal/legal-doc-styles";
import { toastApiError } from "@/src/lib/api-error";
import { useGetPlatformTenantLegalPagesQuery, useSavePlatformTenantLegalPagesMutation } from "@/src/store/api/platform-api";
import type { LegalPageKind, PlatformLegalPages } from "@/src/types/legal-pages";
import type { PlatformTenantDetail } from "@/src/types/platform";

const LABEL: Record<LegalPageKind, string> = { terms: "Terms & Conditions", privacy: "Privacy Policy" };
const MODULE_LABEL: Array<[string, string]> = [
  ["schemes", "Gold schemes"],
  ["ecommerce", "Online store"],
  ["digitalMetals", "Digital gold"],
  ["goldLease", "Gold lease"],
  ["kycMandatory", "KYC to join"],
  ["kycForRedemption", "KYC to redeem"],
  ["onlinePayments", "App payments"],
];
const MAX_HTML = 200_000;

function publicUrl(path: string): string {
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

function hasText(html: string): boolean {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;|\s/g, "").length > 0;
}

/** Platform tenant → Provisioning: public Terms & Privacy, template or the jeweller's own HTML. */
export function PlatformTenantLegalPagesCard({ tenant }: { tenant: PlatformTenantDetail }) {
  const query = useGetPlatformTenantLegalPagesQuery(tenant.id);
  if (query.isError) {
    return (
      <Surface icon={Scale} title="Terms & Privacy pages">
        <div className="p-5"><QueryError error={query.error} onRetry={query.refetch} /></div>
      </Surface>
    );
  }
  if (!query.data) {
    return (
      <Surface icon={Scale} title="Terms & Privacy pages">
        <div className="h-40 animate-pulse rounded-b-2xl bg-muted/40" />
      </Surface>
    );
  }
  return <LegalPagesEditor tenantId={tenant.id} data={query.data} />;
}

function LegalPagesEditor({ tenantId, data }: { tenantId: string; data: PlatformLegalPages }) {
  const [kind, setKind] = useState<LegalPageKind>("terms");
  const saved = data[kind];
  const [enabled, setEnabled] = useState(saved.customEnabled);
  const [draft, setDraft] = useState(saved.customHtml);
  const [preview, setPreview] = useState<"draft" | "template" | null>(null);
  const [save, saving] = useSavePlatformTenantLegalPagesMutation();

  // Reset local edits when switching page or after the server copy changes.
  useEffect(() => {
    setEnabled(saved.customEnabled);
    setDraft(saved.customHtml);
    setPreview(null);
  }, [kind, saved.customEnabled, saved.customHtml]);

  const dirty = enabled !== saved.customEnabled || draft !== saved.customHtml;
  const draftHasText = hasText(draft);
  const tooLong = draft.length > MAX_HTML;
  const url = publicUrl(saved.publicPath);
  const previewHtml = preview === "template" ? saved.templateHtml : draft;
  const srcDoc = useMemo(() => (preview ? legalPreviewDocument(previewHtml) : ""), [preview, previewHtml]);

  async function onSave() {
    if (enabled && !draftHasText) {
      toast.error(`Add the jeweller's own ${LABEL[kind]} before switching it on.`);
      return;
    }
    try {
      await save({ tenantId, [kind]: { customEnabled: enabled, customHtml: draft } }).unwrap();
      toast.success(enabled ? `${LABEL[kind]}: jeweller's own page is live` : `${LABEL[kind]}: template is live`);
    } catch (err) {
      toastApiError(err, `Could not save ${LABEL[kind]}`);
    }
  }

  return (
    <Surface
      icon={Scale}
      title="Terms & Privacy pages"
      description="Public pages for this jeweller. By default they are built from the modules switched on in their Operations settings. If the jeweller has their own, paste it here and it replaces the template."
    >
      <div className="space-y-5 p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-muted-foreground">Template covers:</span>
          {MODULE_LABEL.filter(([key]) => data.modules[key] === true).map(([key, label]) => (
            <span key={key} className="rounded-full border border-[#eaded9] bg-[#fcf7f1] px-2.5 py-1 font-semibold">{label}</span>
          ))}
        </div>

        <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="Legal page">
          {(["terms", "privacy"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${kind === k ? "bg-background shadow-sm" : "text-muted-foreground"}`}
            >
              <FileText className="size-4" aria-hidden />
              {LABEL[k]}
              <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[0.65rem] font-bold uppercase ${data[k].activeSource === "CUSTOM" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
                {data[k].activeSource === "CUSTOM" ? "Own" : "Template"}
              </span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eaded9] px-4 py-3">
          <div className="min-w-0 text-sm">
            <p className="font-semibold">Public link</p>
            <a href={url} target="_blank" rel="noopener noreferrer" className="block truncate text-muted-foreground underline underline-offset-2">{url}</a>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  toast.success("Link copied");
                } catch {
                  toast.error("Could not copy the link");
                }
              }}
            >
              <ClipboardCopy aria-hidden />Copy
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden />Open</a>
            </Button>
          </div>
        </div>

        <label className="flex items-start justify-between gap-4 rounded-xl border border-[#eaded9] px-4 py-3">
          <span className="text-sm">
            <span className="block font-semibold">Use the jeweller&apos;s own {LABEL[kind]}</span>
            <span className="text-muted-foreground">
              When on, visitors see only the HTML below. The Swarna Grow template is not shown. When off, the template is shown and this draft is kept.
            </span>
          </span>
          <Switch checked={enabled} onCheckedChange={setEnabled} aria-label={`Use the jeweller's own ${LABEL[kind]}`} />
        </label>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><FileCode2 className="size-4" aria-hidden />Jeweller&apos;s {LABEL[kind]} (HTML)</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (draftHasText && !window.confirm("Replace the current draft with the template?")) return;
                  setDraft(saved.templateHtml);
                }}
              >
                <RotateCcw aria-hidden />Start from template
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setPreview(preview === "draft" ? null : "draft")} disabled={!draftHasText}>
                <Eye aria-hidden />{preview === "draft" ? "Hide preview" : "Preview draft"}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setPreview(preview === "template" ? null : "template")}>
                <Eye aria-hidden />{preview === "template" ? "Hide template" : "View template"}
              </Button>
            </div>
          </div>
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            rows={14}
            placeholder={"<h1>Terms and Conditions</h1>\n<p>Last updated: …</p>\n<h2>1. …</h2>\n<p>…</p>"}
            className="font-mono text-xs leading-relaxed"
            aria-label={`${LABEL[kind]} HTML`}
          />
          <p className={`text-xs ${tooLong ? "text-destructive" : "text-muted-foreground"}`}>
            Use the same structure as the template: one &lt;h1&gt; title, &lt;h2&gt; sections, &lt;p&gt; and &lt;ul&gt;/&lt;li&gt;. Links, tables and bold text are kept. Scripts, styles, images and forms are removed on save. {draft.length.toLocaleString("en-IN")} / {MAX_HTML.toLocaleString("en-IN")} characters.
          </p>
        </div>

        {preview ? (
          <div className="overflow-hidden rounded-xl border border-[#eaded9]">
            <p className="border-b border-[#eaded9] bg-[#fcf7f1] px-4 py-2 text-xs font-semibold text-muted-foreground">
              {preview === "template" ? "Template preview (from Operations settings)" : "Draft preview (exactly as visitors will see it after save)"}
            </p>
            {/* Empty sandbox: the draft cannot run scripts here. */}
            <iframe title="Legal page preview" sandbox="" srcDoc={srcDoc} className="h-[28rem] w-full bg-white" />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {data.updatedAt
              ? `Last changed ${new Date(data.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}`
              : "Never changed. Both pages use the template."}
            {dirty ? <span className="ml-2 font-semibold text-amber-700">Unsaved changes</span> : null}
          </p>
          <div className="flex gap-2">
            {dirty ? (
              <Button type="button" variant="ghost" onClick={() => { setEnabled(saved.customEnabled); setDraft(saved.customHtml); }}>
                Discard
              </Button>
            ) : null}
            <Button type="button" onClick={onSave} disabled={!dirty || saving.isLoading || tooLong || (enabled && !draftHasText)}>
              <Save aria-hidden />{saving.isLoading ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </div>
    </Surface>
  );
}
