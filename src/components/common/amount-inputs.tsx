"use client";

/**
 * Shared inputs for money, weight and percentages. Each keeps the typed text as a string (so
 * nothing is rounded while typing), only lets a valid amount be typed, and shows its unit
 * inside the box. Convert with the exact helpers in `lib/exact-money.ts` when saving.
 */
import * as React from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

type BaseProps = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: string;
  onValueChange: (next: string) => void;
};

function makeGuard(decimals: number, max?: number) {
  const re = new RegExp(`^\\d*(?:\\.\\d{0,${decimals}})?$`);
  return (text: string) => {
    const clean = text.replace(/[,\s]/g, "");
    if (!re.test(clean)) return false;
    if (max != null && clean !== "" && clean !== "." && Number(clean) > max) return false;
    return true;
  };
}

function UnitInput({
  value,
  onValueChange,
  guard,
  prefix,
  suffix,
  className,
  ...rest
}: BaseProps & { guard: (text: string) => boolean; prefix?: string; suffix?: string }) {
  return (
    <div className="relative">
      {prefix ? (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-ink-muted">
          {prefix}
        </span>
      ) : null}
      <Input
        {...rest}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          if (guard(next)) onValueChange(next.replace(/[,\s]/g, ""));
        }}
        className={cn("tabular-nums", prefix && "pl-7", suffix && "pr-9", className)}
      />
      {suffix ? (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-ink-muted">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

/** Rupees, up to 2 decimals. Save with `rupeesInputToPaiseExact(value)`. */
export function MoneyInput(props: BaseProps) {
  return <UnitInput {...props} guard={makeGuard(2)} prefix="₹" />;
}

/** Grams, up to 3 decimals. Save with `gramsInputToMgExact(value)`. */
export function WeightInput(props: BaseProps) {
  return <UnitInput {...props} guard={makeGuard(3)} suffix="g" />;
}

/** Percent, up to 2 decimals, 0–100. Save with `rupeesInputToPaiseExact(value)` (gives basis points). */
export function PercentInput({ max = 100, ...props }: BaseProps & { max?: number }) {
  return <UnitInput {...props} guard={makeGuard(2, max)} suffix="%" />;
}
