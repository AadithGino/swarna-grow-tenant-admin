"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Building2, Check, ReceiptText, Save, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { FieldLabel, Surface } from "@/src/components/common/page-parts";
import { FormFieldError } from "@/src/components/common/form-field-error";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { toastApiError } from "@/src/lib/api-error";
import { hasPermission } from "@/src/lib/permissions";
import { useAppSelector } from "@/src/store/hooks";
import { useEcommerceWorkspaceNavVisible } from "@/src/features/ecommerce/ecommerce-admin-shared";
import { useDigitalMetalsWorkspaceNavVisible } from "@/src/features/digital-metals/digital-metals-admin-shared";
import {
  storePoliciesFormFromApi,
  storePoliciesPayload,
} from "@/src/features/ecommerce/ecommerce-store-policies-panel";
import {
  detectTaxSetup,
  formatPaise,
  gstinProblem,
  INDIAN_STATES,
  invoicePreview,
  mergeStandardTaxSettings,
  normaliseGstin,
  ownerSignOff,
  STANDARD_INTER_LINES,
  STANDARD_INTRA_LINES,
  STANDARD_TAX_TYPES,
  stateFromGstin,
  type TaxSetupState,
} from "@/src/lib/gst-presets";
import {
  useGetEcommerceFulfilmentSettingsQuery,
  useGetEcommerceTaxSettingsQuery,
  useGetSettingsProfileQuery,
  usePatchSettingsProfileMutation,
  usePutEcommerceFulfilmentSettingsMutation,
  usePutEcommerceTaxSettingsMutation,
} from "@/src/store/api/admin-api";

type Dict = Record<string, unknown>;

/** Re-sends the saved delivery settings unchanged, with a new checkout tax config. */
function fulfilmentPayload(data: Dict, checkoutTaxConfig: Dict) {
  return {
    expectedVersion: Number(data.version ?? 1),
    pickupEnabled: data.pickupEnabled === true,
    pickupBranchIds: (data.pickupBranchIds as string[]) ?? [],
    deliveryEnabled: data.deliveryEnabled === true,
    deliveryChargePaise: data.deliveryChargePaise != null ? Number(data.deliveryChargePaise) : undefined,
    serviceablePincodes: (data.serviceablePincodes as string[]) ?? [],
    schemeCheckoutEnabled: data.schemeCheckoutEnabled === true,
    codEnabled: data.codEnabled === true,
    codPincodes: data.codEnabled === true ? ((data.codPincodes as string[]) ?? []) : [],
    requireCourierTrackingForShipped: data.requireCourierTrackingForShipped === true,
    storePolicies: storePoliciesPayload(storePoliciesFormFromApi(data), data),
    checkoutTaxConfig,
  };
}

const SAMPLE_GOLD = BigInt(5_000_000); // ₹50,000
const SAMPLE_MAKING = BigInt(500_000); // ₹5,000

type Preview = ReturnType<typeof invoicePreview>;

function PreviewColumn({ title, p }: { title: string; p: Preview }) {
  return (
    <div className="rounded-lg border border-line-soft bg-white">
      <p className="border-b border-line-soft px-4 py-2.5 text-[0.82rem] font-semibold text-ink">{title}</p>
      <dl className="space-y-1.5 px-4 py-3 text-[0.85rem] tabular-nums">
        <div className="flex justify-between gap-3"><dt className="text-ink-muted">Gold value</dt><dd>{formatPaise(SAMPLE_GOLD)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-ink-muted">Making charge</dt><dd>{formatPaise(SAMPLE_MAKING)}</dd></div>
        {p.lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-3"><dt className="text-ink-muted">{l.label}</dt><dd>{formatPaise(l.paise)}</dd></div>
        ))}
        <div className="flex justify-between gap-3 border-t border-line-soft pt-1.5 font-semibold text-ink"><dt>Customer pays</dt><dd>{formatPaise(p.total)}</dd></div>
      </dl>
    </div>
  );
}

function InvoicePreview() {
  const same = invoicePreview({ goldPaise: SAMPLE_GOLD, makingPaise: SAMPLE_MAKING, sameState: true });
  const other = invoicePreview({ goldPaise: SAMPLE_GOLD, makingPaise: SAMPLE_MAKING, sameState: false });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <PreviewColumn title="Customer in your state" p={same} />
      <PreviewColumn title="Customer in another state" p={other} />
    </div>
  );
}

function SetupBadge({ state }: { state: TaxSetupState }) {
  const map = {
    STANDARD: { label: "Standard GST is on", cls: "bg-good-soft text-good" },
    CUSTOM: { label: "Custom setup", cls: "bg-warn-soft text-warn" },
    NOT_SET: { label: "Not set up", cls: "bg-bad-soft text-bad" },
  } as const;
  const m = map[state];
  return <span className={cn("rounded-full px-2.5 py-1 text-[0.72rem] font-semibold", m.cls)}>{m.label}</span>;
}

/**
 * Business & GST: who you are on the invoice, and how GST works for what you sell.
 * Entered once here; the store checkout and invoices read it.
 */
export function BusinessGstPanel() {
  const user = useAppSelector((s) => s.session.session?.user);
  const canWrite = hasPermission(user, "settings.write");
  const store = useEcommerceWorkspaceNavVisible();
  const digital = useDigitalMetalsWorkspaceNavVisible();
  const storeOn = store.showEcommerceNav;

  const profile = useGetSettingsProfileQuery();
  const tax = useGetEcommerceTaxSettingsQuery(undefined, { skip: !storeOn });
  const fulfilment = useGetEcommerceFulfilmentSettingsQuery(undefined, { skip: !storeOn });
  const [patchProfile] = usePatchSettingsProfileMutation();
  const [putTax] = usePutEcommerceTaxSettingsMutation();
  const [putFulfilment] = usePutEcommerceFulfilmentSettingsMutation();

  const p = profile.data as Dict | undefined;
  const cfg = (fulfilment.data?.checkoutTaxConfig ?? {}) as Dict;
  const taxData = (tax.data ?? {}) as Dict;

  const detected = useMemo(
    () =>
      detectTaxSetup({
        rates: (taxData.rates as never) ?? [],
        hsnSacMappings: (taxData.hsnSacMappings as never) ?? [],
        checkoutTaxConfig: cfg as never,
      }),
    [taxData, cfg],
  );

  // Pre-fill from whichever place already has a value.
  const seed = JSON.stringify([p?.gstin, p?.businessName, cfg.sellerGstin, cfg.sellerLegalName, cfg.registeredState, detected]);
  const [appliedSeed, setAppliedSeed] = useState("");
  const [legalName, setLegalName] = useState("");
  const [gstin, setGstin] = useState("");
  const [manualState, setManualState] = useState("");
  const [choice, setChoice] = useState<"STANDARD" | "CUSTOM">("STANDARD");
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const loaded = !profile.isLoading && (!storeOn || (!tax.isLoading && !fulfilment.isLoading));
  if (loaded && appliedSeed !== seed) {
    setAppliedSeed(seed);
    setLegalName(String(cfg.sellerLegalName || p?.businessName || ""));
    setGstin(normaliseGstin(String(cfg.sellerGstin || p?.gstin || "")));
    setManualState(String(cfg.registeredState || (p?.address as Dict | undefined)?.state || ""));
    setChoice(detected === "CUSTOM" ? "CUSTOM" : "STANDARD");
  }

  if (!loaded) return <PageSkeleton cards={2} />;
  if (profile.isError) return <QueryError error={profile.error} onRetry={profile.refetch} />;

  const gstinErr = gstinProblem(gstin);
  const derivedState = stateFromGstin(gstin);
  const registeredState = derivedState ?? manualState;
  const address = p?.address as Dict | undefined;
  const addressText = [address?.line1, address?.city, address?.state, address?.pincode].filter(Boolean).join(", ");
  const storeErr = storeOn && (tax.isError || fulfilment.isError);

  async function save() {
    setTouched(true);
    if (gstinErr) {
      toast.error(gstinErr);
      return;
    }
    if (storeOn && !legalName.trim()) {
      toast.error("Enter the legal name printed on your GST certificate.");
      return;
    }
    if (storeOn && !registeredState) {
      toast.error("Pick the state you're registered in.");
      return;
    }
    setSaving(true);
    const failed: string[] = [];
    // 1. Business profile (GSTIN is shared with schemes and invoices).
    try {
      await patchProfile({ gstin: gstin || null, expectedVersion: (p?.audit as Dict | undefined)?.version } as never).unwrap();
    } catch (err) {
      failed.push("business profile");
      toastApiError(err, "Could not save the GSTIN to your business profile");
    }
    if (storeOn && tax.data && fulfilment.data) {
      // 2. Tax types and HSN codes (standard preset only).
      if (choice === "STANDARD") {
        try {
          const merged = mergeStandardTaxSettings(
            ((taxData.rates as never[]) ?? []) as never,
            ((taxData.hsnSacMappings as never[]) ?? []) as never,
          );
          const hasPersisted = Boolean(taxData.updatedAt) || ((taxData.rates as unknown[]) ?? []).length > 0;
          await putTax({ ...(hasPersisted ? { expectedVersion: Number(taxData.version ?? 1) } : {}), ...merged } as never).unwrap();
        } catch (err) {
          failed.push("product tax types");
          toastApiError(err, "Could not save product tax types");
        }
      }
      // 3. Checkout: identity, GST split and the owner's sign-off.
      try {
        const existingStates = (cfg.supportedDestinationStates as string[]) ?? [];
        const checkoutTaxConfig: Dict = {
          ...cfg,
          sellerLegalName: legalName.trim(),
          sellerGstin: gstin,
          registeredState,
          defaultPlaceOfSupplyState: String(cfg.defaultPlaceOfSupplyState || registeredState),
          supportedDestinationStates: existingStates.length ? existingStates : [registeredState],
          ...ownerSignOff(String(p?.ownerName ?? user?.name ?? "")),
        };
        if (choice === "STANDARD") {
          checkoutTaxConfig.presentation = "ACCOUNTANT_COMPONENT_APPROVED";
          checkoutTaxConfig.defaultItemTaxClassification = "JEWELLERY";
          checkoutTaxConfig.componentLines = STANDARD_INTRA_LINES;
          checkoutTaxConfig.componentRules = [
            { supplyCase: "INTRA_STATE", componentLines: STANDARD_INTRA_LINES },
            { supplyCase: "INTER_STATE", componentLines: STANDARD_INTER_LINES },
          ];
        }
        delete checkoutTaxConfig.updatedAt;
        delete checkoutTaxConfig.deliveryAllPincodes;
        await putFulfilment(fulfilmentPayload(fulfilment.data as Dict, checkoutTaxConfig) as never).unwrap();
      } catch (err) {
        failed.push("checkout GST");
        toastApiError(err, "Could not save checkout GST");
      }
    }
    setSaving(false);
    if (!failed.length) toast.success("Business & GST saved");
    else toast.message(`Saved, except ${failed.join(" and ")}. Press Save again to retry.`);
    void profile.refetch();
    if (storeOn) {
      void tax.refetch();
      void fulfilment.refetch();
    }
  }

  return (
    <div className="space-y-6" data-tour="business-gst">
      <Surface
        icon={Building2}
        title="Your business on the invoice"
        description="Entered once. Scheme receipts, store invoices and digital gold all use it."
      >
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel>Legal name</FieldLabel>
            <Input
              value={legalName}
              disabled={!canWrite}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="As printed on your GST certificate"
              className="h-11"
            />
            {touched && storeOn && !legalName.trim() ? <FormFieldError message="Enter your legal name." /> : null}
          </div>
          <div>
            <FieldLabel>GSTIN</FieldLabel>
            <Input
              value={gstin}
              disabled={!canWrite}
              onChange={(e) => setGstin(normaliseGstin(e.target.value))}
              onBlur={() => setTouched(true)}
              placeholder="32ABCDE1234F1Z5"
              className={cn("h-11 font-mono tracking-wide", touched && gstinErr && "border-red-600")}
              aria-invalid={Boolean(touched && gstinErr)}
            />
            {touched && gstinErr ? <FormFieldError message={gstinErr} /> : null}
          </div>
          <div>
            <FieldLabel>Registered state</FieldLabel>
            {derivedState ? (
              <div className="flex h-11 items-center justify-between rounded-xl border border-line bg-surface-soft px-3 text-sm">
                <span className="font-medium text-ink">{derivedState}</span>
                <span className="text-[0.75rem] text-ink-muted">From your GSTIN</span>
              </div>
            ) : (
              <Select value={manualState || "__none"} onValueChange={(v) => setManualState(v === "__none" ? "" : v)} disabled={!canWrite}>
                <SelectTrigger className="h-11 w-full">
                  <SelectValue placeholder="Pick a state" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Pick a state</SelectItem>
                  {INDIAN_STATES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="sm:col-span-2 rounded-xl bg-surface-soft px-4 py-3 text-sm">
            <p className="text-ink-muted">Registered address</p>
            <p className="mt-0.5 text-ink">{addressText || "Not added yet"}</p>
            <Link href="/settings/profile" className="mt-1 inline-block text-[0.82rem] font-semibold text-wine hover:underline">
              Change in Business profile
            </Link>
          </div>
        </div>
      </Surface>

      {storeOn ? (
        <Surface
          icon={ReceiptText}
          title="GST on what you sell"
          description="Pick a setup once. The store works out CGST and SGST, or IGST, and the HSN code for every bill."
          action={<SetupBadge state={detected} />}
        >
          {storeErr ? (
            <QueryError error={tax.error ?? fulfilment.error} onRetry={() => { void tax.refetch(); void fulfilment.refetch(); }} />
          ) : (
            <div className="space-y-5 p-5">
              <div role="radiogroup" aria-label="GST setup" className="grid gap-3 md:grid-cols-2">
                <button
                  type="button"
                  role="radio"
                  aria-checked={choice === "STANDARD"}
                  disabled={!canWrite}
                  onClick={() => setChoice("STANDARD")}
                  className={cn(
                    "rounded-xl border p-4 text-left transition-colors",
                    choice === "STANDARD" ? "border-wine bg-[#fffaf8] ring-1 ring-wine/30" : "border-line bg-white hover:border-wine/30",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">Standard jeweller GST</span>
                    {choice === "STANDARD" ? <Check className="size-4 text-wine" aria-hidden /> : <span className="text-[0.72rem] font-semibold text-wine">Recommended</span>}
                  </span>
                  <span className="mt-1 block text-[0.84rem] leading-relaxed text-ink-muted">
                    3% on the full value. Making charges stay a separate line on the bill and are taxed with the gold.
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={choice === "CUSTOM"}
                  disabled={!canWrite}
                  onClick={() => setChoice("CUSTOM")}
                  className={cn(
                    "rounded-xl border p-4 text-left transition-colors",
                    choice === "CUSTOM" ? "border-wine bg-[#fffaf8] ring-1 ring-wine/30" : "border-line bg-white hover:border-wine/30",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">Custom</span>
                    {choice === "CUSTOM" ? <Check className="size-4 text-wine" aria-hidden /> : null}
                  </span>
                  <span className="mt-1 block text-[0.84rem] leading-relaxed text-ink-muted">
                    Your accountant gave you different rates or codes. You set every rate and HSN code by hand.
                  </span>
                </button>
              </div>

              {choice === "STANDARD" ? (
                <div className="overflow-hidden rounded-xl border border-line-soft">
                  <table className="w-full text-[0.85rem]">
                    <thead className="bg-surface-soft text-left text-[0.76rem] text-ink-muted">
                      <tr>
                        <th className="px-4 py-2 font-medium">Tax type</th>
                        <th className="px-4 py-2 font-medium">GST</th>
                        <th className="px-4 py-2 font-medium">HSN</th>
                        <th className="hidden px-4 py-2 font-medium sm:table-cell">Used for</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-soft">
                      {STANDARD_TAX_TYPES.map((t) => (
                        <tr key={t.code}>
                          <td className="px-4 py-2.5 font-medium text-ink">{t.label.replace(/ \(3%\)$/, "")}</td>
                          <td className="px-4 py-2.5 tabular-nums">{t.rateBps / 100}%</td>
                          <td className="px-4 py-2.5 font-mono">{t.hsn}</td>
                          <td className="hidden px-4 py-2.5 text-ink-muted sm:table-cell">{t.usedFor}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="border-t border-line-soft bg-white px-4 py-2.5 text-[0.8rem] text-ink-muted">
                    Same state: CGST 1.5% + SGST 1.5%. Another state: IGST 3%. Products pick a tax type; new products default to Jewellery.
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-soft bg-surface-soft px-4 py-3 text-sm">
                  <p className="text-ink-muted">Rates, HSN codes and the CGST, SGST and IGST lines are set by hand.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm" className="rounded-lg">
                      <Link href="/ecommerce/tax">Rates & HSN codes</Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="rounded-lg">
                      <Link href="/ecommerce/fulfilment">GST lines at checkout</Link>
                    </Button>
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 text-[0.82rem] font-semibold text-ink">What the customer sees on a ₹50,000 bill with ₹5,000 making</p>
                <InvoicePreview />
              </div>
              <p className="text-[0.78rem] text-ink-muted">
                When you save, checkout records that you confirmed this setup (your name and today&apos;s date). No separate accountant sign-off is needed.
              </p>
            </div>
          )}
        </Surface>
      ) : null}

      {digital.showDigitalMetalsNav ? (
        <Surface icon={Settings2} title="Digital gold & silver" description="Digital gold has its own fee and tax lines because it's taxed on the metal value of each purchase.">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
            <p className="text-ink-muted">Use the standard 3% GST there with one click, or set your own lines.</p>
            <Button asChild variant="outline" size="sm" className="rounded-lg">
              <Link href="/digital-metals/settings">
                Fees & tax <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </Surface>
      ) : null}

      <div className="sticky bottom-3 z-10 flex justify-end">
        <Button onClick={save} disabled={!canWrite || saving} className="h-11 rounded-xl px-6 shadow-lg max-sm:w-full" data-tour="business-gst-save">
          <Save /> {saving ? "Saving…" : "Save business & GST"}
        </Button>
      </div>
    </div>
  );
}
