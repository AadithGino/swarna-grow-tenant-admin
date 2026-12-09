"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { applyThisMonthRange } from "@/src/lib/list-date-range";
import { cn } from "@/lib/utils";
import { CalendarRange } from "lucide-react";

/** Backend workboard presets (see resolveDatePreset). */
export type WorkboardDatePreset =
  | "TODAY"
  | "TOMORROW"
  | "THIS_WEEK"
  | "NEXT_7_DAYS"
  | "CUSTOM";

const WORKBOARD_PRESET_OPTIONS: {
  value: WorkboardDatePreset;
  label: string;
}[] = [
  { value: "TODAY", label: "Today" },
  { value: "TOMORROW", label: "Tomorrow" },
  { value: "THIS_WEEK", label: "This week" },
  { value: "NEXT_7_DAYS", label: "Next 7 days" },
  { value: "CUSTOM", label: "Custom range" },
];

export function WorkboardDateRangeFilter({
  mode,
  onModeChange,
  from,
  to,
  onFromChange,
  onToChange,
  label = "Due",
}: {
  mode: WorkboardDatePreset;
  onModeChange: (mode: WorkboardDatePreset) => void;
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  label?: string;
}) {
  return (
    <div
      className="flex min-h-10 flex-wrap items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-[3px] text-[0.88rem]"
      role="group"
      aria-label={`${label} date range`}
    >
      <CalendarRange className="size-4 shrink-0 text-gold" aria-hidden />
      <span className="text-ink-faint">{label}</span>
      <span className="mx-0.5 h-3.5 w-px bg-line" aria-hidden />
      <Select
        value={mode}
        onValueChange={(v) => onModeChange(v as WorkboardDatePreset)}
      >
        <SelectTrigger className="h-8 w-auto gap-1 border-0 bg-transparent px-1 font-medium text-ink shadow-none focus-visible:ring-2 focus-visible:ring-wine/25 [&>svg:last-child]:opacity-60">
          <SelectValue placeholder="Period" />
        </SelectTrigger>
        <SelectContent>
          {WORKBOARD_PRESET_OPTIONS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {mode === "CUSTOM" ? (
        <>
          <Input
            type="date"
            aria-label="From date"
            className="h-8 w-[8.6rem] rounded-lg border-0 bg-surface-soft px-2 text-sm text-ink shadow-none focus-visible:ring-2 focus-visible:ring-wine/25"
            value={from}
            max={to}
            onChange={(e) => onFromChange(e.target.value)}
          />
          <span className="text-xs text-[#9a8a8e]" aria-hidden>
            –
          </span>
          <Input
            type="date"
            aria-label="To date"
            className="h-8 w-[8.6rem] rounded-lg border-0 bg-surface-soft px-2 text-sm text-ink shadow-none focus-visible:ring-2 focus-visible:ring-wine/25"
            value={to}
            min={from}
            onChange={(e) => onToChange(e.target.value)}
          />
        </>
      ) : null}
    </div>
  );
}

export function DateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
  label = "Period",
  presetLabel = "This month",
  onPreset,
  className,
}: {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  label?: string;
  presetLabel?: string;
  onPreset?: () => void;
  className?: string;
}) {
  const applyPreset =
    onPreset ??
    (() => {
      const { from: presetFrom, to: presetTo } = applyThisMonthRange();
      onFromChange(presetFrom);
      onToChange(presetTo);
    });

  return (
    <div
      className={cn(
        "flex min-h-10 flex-wrap items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-[3px] text-[0.88rem]",
        className,
      )}
      role="group"
      aria-label={`${label} date range`}
    >
      <CalendarRange className="size-4 shrink-0 text-gold" aria-hidden />
      <span className="text-ink-faint">{label}</span>
      <span className="mx-0.5 h-3.5 w-px bg-line" aria-hidden />
      <Input
        type="date"
        aria-label="From date"
        className="h-8 w-[8.6rem] rounded-lg border-0 bg-surface-soft px-2 text-sm text-ink shadow-none focus-visible:ring-2 focus-visible:ring-wine/25"
        value={from}
        max={to}
        onChange={(e) => onFromChange(e.target.value)}
      />
      <span className="text-xs text-[#9a8a8e]" aria-hidden>
        –
      </span>
      <Input
        type="date"
        aria-label="To date"
        className="h-8 w-[8.6rem] rounded-lg border-0 bg-surface-soft px-2 text-sm text-ink shadow-none focus-visible:ring-2 focus-visible:ring-wine/25"
        value={to}
        min={from}
        onChange={(e) => onToChange(e.target.value)}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 shrink-0 px-2 text-xs text-[#5c4a4e] hover:bg-white/80"
        onClick={applyPreset}
      >
        {presetLabel}
      </Button>
    </div>
  );
}
