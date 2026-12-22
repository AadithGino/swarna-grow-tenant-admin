import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoneyInput, WeightInput } from "@/src/components/common/amount-inputs";
import { FieldLabel } from "@/src/components/common/page-parts";
import { gramsInputToMgExact, rupeesInputToPaiseExact } from "@/src/lib/exact-money";
import type { OneTimeGoldRules } from "@/src/types/one-time-gold";

function formatValueForBasis(basis: OneTimeGoldRules["basis"], value: number): string {
  if (!value) return "";
  if (basis === "FIXED_WEIGHT_MG") return String(value / 1000);
  if (basis === "RUPEE_PAISE") return String(value / 100);
  return String(value);
}

export function OneTimeGoldFields({ rules, disabled, onChange }: {
  rules: OneTimeGoldRules;
  disabled?: boolean;
  onChange: (rules: OneTimeGoldRules) => void;
}) {
  const id = useId();
  const [valueText, setValueText] = useState(() => formatValueForBasis(rules.basis, rules.value));

  useEffect(() => {
    const parsed =
      rules.basis === "FIXED_WEIGHT_MG"
        ? gramsInputToMgExact(valueText)
        : rules.basis === "RUPEE_PAISE"
          ? rupeesInputToPaiseExact(valueText)
          : valueText.trim() === ""
            ? 0
            : Number(valueText);
    if ((parsed ?? 0) !== rules.value) {
      setValueText(formatValueForBasis(rules.basis, rules.value));
    }
  }, [rules.basis, rules.value]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <FieldLabel htmlFor={`${id}-timing`}>Bonus credit timing</FieldLabel>
        <Select value={rules.timing} disabled={disabled} onValueChange={(timing: OneTimeGoldRules["timing"]) =>
          onChange({ ...rules, timing, amountPeriod: timing === "AT_MATURITY" ? "TERM_TOTAL" : rules.amountPeriod })}>
          <SelectTrigger id={`${id}-timing`} className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="AT_MATURITY">At maturity</SelectItem>
            <SelectItem value="MONTHLY">Monthly</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <FieldLabel htmlFor={`${id}-basis`}>Calculate bonus as</FieldLabel>
        <Select value={rules.basis} disabled={disabled} onValueChange={(basis: OneTimeGoldRules["basis"]) => {
          setValueText("");
          onChange({ ...rules, basis, value: 0 });
        }}>
          <SelectTrigger id={`${id}-basis`} className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="PRINCIPAL_PERCENT">Percentage of principal gold</SelectItem>
            <SelectItem value="FIXED_WEIGHT_MG">Fixed gold weight</SelectItem>
            <SelectItem value="RUPEE_PAISE">Rupee amount converted to gold</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {rules.timing === "MONTHLY" && <div>
        <FieldLabel htmlFor={`${id}-period`}>Amount applies to</FieldLabel>
        <Select value={rules.amountPeriod} disabled={disabled} onValueChange={(amountPeriod: OneTimeGoldRules["amountPeriod"]) => onChange({ ...rules, amountPeriod })}>
          <SelectTrigger id={`${id}-period`} className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="TERM_TOTAL">Whole term, split across months</SelectItem>
            <SelectItem value="PER_PERIOD">Each month</SelectItem>
          </SelectContent>
        </Select>
      </div>}
      <div>
        <FieldLabel htmlFor={`${id}-value`}>Bonus ({rules.basis === "PRINCIPAL_PERCENT" ? "%" : rules.basis === "FIXED_WEIGHT_MG" ? "g" : "₹"})</FieldLabel>
        {rules.basis === "FIXED_WEIGHT_MG" ? (
          <WeightInput
            id={`${id}-value`}
            disabled={disabled}
            value={valueText}
            placeholder="0.500"
            onValueChange={(v) => {
              setValueText(v);
              if (v === "") return onChange({ ...rules, value: 0 });
              const mg = gramsInputToMgExact(v);
              if (mg != null) onChange({ ...rules, value: mg });
            }}
          />
        ) : rules.basis === "RUPEE_PAISE" ? (
          <MoneyInput
            id={`${id}-value`}
            disabled={disabled}
            value={valueText}
            placeholder="500"
            onValueChange={(v) => {
              setValueText(v);
              if (v === "") return onChange({ ...rules, value: 0 });
              const paise = rupeesInputToPaiseExact(v);
              if (paise != null) onChange({ ...rules, value: paise });
            }}
          />
        ) : (
          <Input
            id={`${id}-value`}
            type="number"
            min={1}
            max={100}
            step={1}
            disabled={disabled}
            value={valueText}
            onChange={(event) => {
              const v = event.target.value;
              setValueText(v);
              onChange({ ...rules, value: v === "" ? 0 : Math.round(Number(v)) });
            }}
          />
        )}
      </div>
    </div>
  );
}
