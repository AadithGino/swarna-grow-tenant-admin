"use client";

import { useEffect, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoneyInput, PercentInput } from "@/src/components/common/amount-inputs";
import { FieldLabel } from "@/src/components/common/page-parts";
import { FormSection, ToggleRow } from "./plan-builder-ui";
import { money } from "@/src/lib/format";
import type { SchemePurchaseRules } from "./plan-builder-form";
import { bpsToPercentText, rupeesInputToPaiseExact } from "@/src/lib/exact-money";

function paiseToText(paise: number | undefined): string {
  if (paise == null) return "";
  return bpsToPercentText(paise);
}

export function SchemePurchaseFields({ rules, onChange, gold, locked }: {
  rules?: SchemePurchaseRules;
  onChange: (rules?: SchemePurchaseRules) => void;
  gold: boolean;
  locked: boolean;
}) {
  const waiver = rules?.makingChargeWaiver;
  const [waiverPercentText, setWaiverPercentText] = useState(() =>
    waiver?.kind === "PERCENT" ? bpsToPercentText(waiver.basisPoints) : "",
  );
  const [waiverAmountText, setWaiverAmountText] = useState(() =>
    waiver?.kind === "FIXED" ? paiseToText(waiver.amountPaise) : "",
  );
  const [waiverCapText, setWaiverCapText] = useState(() => paiseToText(rules?.waiverCapPaise));

  useEffect(() => {
    if (waiver?.kind === "PERCENT") {
      const parsed = waiverPercentText === "" ? 0 : rupeesInputToPaiseExact(waiverPercentText);
      if (parsed !== waiver.basisPoints) setWaiverPercentText(bpsToPercentText(waiver.basisPoints));
    } else if (waiverPercentText !== "") {
      setWaiverPercentText("");
    }
  }, [waiver?.kind, waiver?.kind === "PERCENT" ? waiver.basisPoints : null]);

  useEffect(() => {
    if (waiver?.kind === "FIXED") {
      const parsed = waiverAmountText === "" ? 0 : rupeesInputToPaiseExact(waiverAmountText);
      if (parsed !== waiver.amountPaise) setWaiverAmountText(paiseToText(waiver.amountPaise));
    } else if (waiverAmountText !== "") {
      setWaiverAmountText("");
    }
  }, [waiver?.kind, waiver?.kind === "FIXED" ? waiver.amountPaise : null]);

  useEffect(() => {
    if (rules?.waiverCapPaise === undefined) {
      if (waiverCapText !== "") setWaiverCapText("");
    } else {
      const parsed = rupeesInputToPaiseExact(waiverCapText);
      if (parsed !== rules.waiverCapPaise) setWaiverCapText(paiseToText(rules.waiverCapPaise));
    }
  }, [rules?.waiverCapPaise]);
  const honour = waiver?.kind === "FULL" ? "Full making-charge waiver"
    : waiver?.kind === "PERCENT" ? `${waiver.basisPoints / 100}% off making charges`
    : waiver?.kind === "FIXED" ? `${money(waiver.amountPaise / 100)} off making charges` : undefined;
  const set = (patch: Partial<SchemePurchaseRules>) => {
    if (rules) onChange({ ...rules, ...patch });
  };
  return (
    <FormSection title="Purchase adjustment and making-charge honour">
      <ToggleRow
        label="Configure scheme purchases"
        checked={Boolean(rules)}
        disabled={locked}
        onCheckedChange={(enabled) => onChange(enabled ? { channel: "BRANCH", settlementBases: ["CASH_VALUE"] } : undefined)}
      />
      {rules && (
        <fieldset disabled={locked} className="space-y-4">
          <div>
            <FieldLabel>Purchase channel</FieldLabel>
            <Select value={rules.channel} onValueChange={(value) => set({ channel: value as SchemePurchaseRules["channel"] })}>
              <SelectTrigger aria-label="Purchase channel"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="BRANCH">Branch</SelectItem>
                <SelectItem value="ONLINE">Online</SelectItem>
                <SelectItem value="BOTH">Branch and online</SelectItem>
              </SelectContent>
            </Select>
            <p className="mt-1 text-sm text-muted-foreground">Staff approve online scheme purchases from the order detail page.</p>
          </div>
          {gold && (
            <div className="space-y-2">
              <FieldLabel>Settlement basis</FieldLabel>
              {([["CASH_VALUE", "Cash value"], ["GOLD_WEIGHT", "Gold weight"]] as const).map(([basis, label]) => {
                const checked = rules.settlementBases.includes(basis);
                return (
                  <label key={basis} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={checked} disabled={locked || (checked && rules.settlementBases.length === 1)}
                      onCheckedChange={(enabled) => set({ settlementBases: enabled
                        ? [...rules.settlementBases, basis]
                        : rules.settlementBases.filter((item) => item !== basis) })} />
                    {label}
                  </label>
                );
              })}
            </div>
          )}
          <div>
            <FieldLabel>Making-charge waiver</FieldLabel>
            <Select value={waiver?.kind ?? "NONE"} onValueChange={(kind) => {
              if (kind === "FULL") set({ makingChargeWaiver: { kind } });
              else if (kind === "PERCENT") set({ makingChargeWaiver: { kind, basisPoints: 5000 } });
              else if (kind === "FIXED") set({ makingChargeWaiver: { kind, amountPaise: 10000 } });
              else set({ makingChargeWaiver: undefined, waiverCapPaise: undefined });
            }}>
              <SelectTrigger aria-label="Making-charge waiver"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">No waiver</SelectItem>
                <SelectItem value="FULL">Full waiver</SelectItem>
                <SelectItem value="PERCENT">Percentage</SelectItem>
                <SelectItem value="FIXED">Fixed amount</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {waiver?.kind === "PERCENT" && <label className="block text-sm">
            Waiver percentage
            <PercentInput
              value={waiverPercentText}
              disabled={locked}
              placeholder="50"
              aria-label="Waiver percentage"
              onValueChange={(v) => {
                setWaiverPercentText(v);
                if (v === "") {
                  set({ makingChargeWaiver: { kind: "PERCENT", basisPoints: 0 } });
                  return;
                }
                const bps = rupeesInputToPaiseExact(v);
                if (bps != null) set({ makingChargeWaiver: { kind: "PERCENT", basisPoints: bps } });
              }}
            />
          </label>}
          {waiver?.kind === "FIXED" && <label className="block text-sm">
            Waiver amount (₹)
            <MoneyInput
              value={waiverAmountText}
              disabled={locked}
              placeholder="100"
              aria-label="Waiver amount"
              onValueChange={(v) => {
                setWaiverAmountText(v);
                if (v === "") {
                  set({ makingChargeWaiver: { kind: "FIXED", amountPaise: 0 } });
                  return;
                }
                const paise = rupeesInputToPaiseExact(v);
                if (paise != null) set({ makingChargeWaiver: { kind: "FIXED", amountPaise: paise } });
              }}
            />
          </label>}
          {waiver && <label className="block text-sm">
            Total waiver cap (₹, optional)
            <MoneyInput
              value={waiverCapText}
              disabled={locked}
              placeholder="Optional"
              aria-label="Total waiver cap"
              onValueChange={(v) => {
                setWaiverCapText(v);
                if (v === "") return set({ waiverCapPaise: undefined });
                const paise = rupeesInputToPaiseExact(v);
                if (paise != null) set({ waiverCapPaise: paise });
              }}
            />
          </label>}
          {honour && <p className="rounded-xl border bg-muted/30 p-3 text-sm">
            {honour}{rules.waiverCapPaise ? ` · Up to ${money(rules.waiverCapPaise / 100)} total` : ""}
          </p>}
        </fieldset>
      )}
    </FormSection>
  );
}
