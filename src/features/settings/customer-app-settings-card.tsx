"use client";

import { useState } from "react";
import { Save, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldLabel, Surface } from "@/src/components/common/page-parts";
import { handleFormApiError } from "@/src/lib/form-api-error";
import { cn } from "@/lib/utils";
import {
  useGetSettingsBrandingQuery,
  usePatchSettingsBrandingMutation,
} from "@/src/store/api/admin-api";

type Design = "DEFAULT" | "PORTAL";

type CustomerAppForm = {
  customerAppDesign: Design;
  storeHours: string;
  storeMapUrl: string;
  whatsappNumber: string;
};

const DESIGNS: { value: Design; label: string; hint: string }[] = [
  { value: "DEFAULT", label: "Classic", hint: "Tabs for schemes, payments and help" },
  { value: "PORTAL", label: "Portal", hint: "Card-led home with a softer look" },
];

function fromBranding(data: Record<string, unknown> | undefined): CustomerAppForm {
  return {
    customerAppDesign: data?.customerAppDesign === "PORTAL" ? "PORTAL" : "DEFAULT",
    storeHours: String(data?.storeHours ?? ""),
    storeMapUrl: String(data?.storeMapUrl ?? ""),
    whatsappNumber: String(data?.whatsappNumber ?? ""),
  };
}

export function validateCustomerAppForm(form: CustomerAppForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (form.storeMapUrl.trim() && !/^https:\/\//i.test(form.storeMapUrl.trim())) {
    errors.storeMapUrl = "Paste a link that starts with https://";
  }
  if (form.whatsappNumber.trim() && !/^\+?[0-9 ]{10,16}$/.test(form.whatsappNumber.trim())) {
    errors.whatsappNumber = "Enter a phone number, for example +91 98765 43210";
  }
  if (form.storeHours.length > 200) errors.storeHours = "Keep this under 200 characters";
  return errors;
}

/**
 * Customer app settings the shop controls: which design customers get, and the
 * details on the app's store card (shown when they redeem, collect or ask for help).
 */
export function CustomerAppSettingsCard() {
  const brandingQuery = useGetSettingsBrandingQuery();
  const [patchBranding, { isLoading: saving }] = usePatchSettingsBrandingMutation();
  const data = brandingQuery.data as Record<string, unknown> | undefined;
  const seed = data ? JSON.stringify(fromBranding(data)) : "";
  const [appliedSeed, setAppliedSeed] = useState("");
  const [form, setForm] = useState<CustomerAppForm>(fromBranding(undefined));
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (data && appliedSeed !== seed) {
    setAppliedSeed(seed);
    setForm(fromBranding(data));
  }

  const set = <K extends keyof CustomerAppForm>(key: K, value: CustomerAppForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const save = async () => {
    const found = validateCustomerAppForm(form);
    if (Object.keys(found).length) {
      setErrors(found);
      toast.error("Fix the highlighted fields.");
      return;
    }
    try {
      await patchBranding({
        customerAppDesign: form.customerAppDesign,
        storeHours: form.storeHours.trim(),
        storeMapUrl: form.storeMapUrl.trim(),
        whatsappNumber: form.whatsappNumber.trim(),
        expectedVersion: (data?.audit as { version?: number } | undefined)?.version,
      }).unwrap();
      toast.success("Customer app settings saved");
    } catch (err) {
      handleFormApiError(err, {
        setFieldErrors: setErrors,
        fallback: "Could not save customer app settings",
      });
    }
  };

  return (
    <Surface
      title="Customer app"
      description="The design your customers see, and the shop details shown when they come to collect"
    >
      <div className="space-y-5 p-6">
        <div>
          <FieldLabel>App design</FieldLabel>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="App design">
            {DESIGNS.map((design) => {
              const selected = form.customerAppDesign === design.value;
              return (
                <button
                  key={design.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => set("customerAppDesign", design.value)}
                  className={cn(
                    "flex items-start gap-3 rounded-2xl border p-4 text-left transition",
                    selected ? "border-[#730321] bg-[#730321]/5" : "border-[#E8DFD0] hover:bg-[#FDF8F0]",
                  )}
                >
                  <Smartphone className="mt-0.5 size-5 shrink-0 text-[#730321]" />
                  <span>
                    <span className="block font-semibold">{design.label}</span>
                    <span className="block text-sm text-muted-foreground">{design.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Customers get this design the next time they open the app.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="store-hours">Opening hours</FieldLabel>
            <Input
              id="store-hours"
              placeholder="Mon to Sat, 10am to 8pm"
              value={form.storeHours}
              onChange={(e) => set("storeHours", e.target.value)}
              aria-invalid={Boolean(errors.storeHours)}
              className={cn(errors.storeHours && "border-red-600")}
            />
            {errors.storeHours ? <p className="mt-1 text-xs text-red-700">{errors.storeHours}</p> : null}
          </div>
          <div>
            <FieldLabel htmlFor="store-whatsapp">WhatsApp number</FieldLabel>
            <Input
              id="store-whatsapp"
              inputMode="tel"
              placeholder="+91 98765 43210"
              value={form.whatsappNumber}
              onChange={(e) => set("whatsappNumber", e.target.value)}
              aria-invalid={Boolean(errors.whatsappNumber)}
              className={cn(errors.whatsappNumber && "border-red-600")}
            />
            {errors.whatsappNumber ? <p className="mt-1 text-xs text-red-700">{errors.whatsappNumber}</p> : null}
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="store-map">Map link</FieldLabel>
          <Input
            id="store-map"
            inputMode="url"
            placeholder="https://maps.app.goo.gl/…"
            value={form.storeMapUrl}
            onChange={(e) => set("storeMapUrl", e.target.value)}
            aria-invalid={Boolean(errors.storeMapUrl)}
            className={cn(errors.storeMapUrl && "border-red-600")}
          />
          {errors.storeMapUrl ? (
            <p className="mt-1 text-xs text-red-700">{errors.storeMapUrl}</p>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              Opens directions to the shop. The address comes from your shop profile.
            </p>
          )}
        </div>

        <div className="flex justify-end">
          <Button disabled={saving || !data} onClick={save}>
            <Save />
            {saving ? "Saving…" : "Save customer app settings"}
          </Button>
        </div>
      </div>
    </Surface>
  );
}
