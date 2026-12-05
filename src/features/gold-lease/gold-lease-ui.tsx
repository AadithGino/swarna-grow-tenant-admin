"use client";

import { CheckCircle2, CircleDashed, Clock3, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  formatLeaseDate,
  formatLeasePeriod,
  leaseLineKindLabel,
  leaseLineState,
  leaseStatusLabel,
  type GoldLeaseLine,
} from "@/src/lib/gold-lease";

export function LeaseStatusBadge({ status, className }: { status: string; className?: string }) {
  const tone =
    status === "ACTIVE"
      ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
      : status === "MATURED"
        ? "bg-sky-50 text-sky-800 ring-sky-200"
        : "bg-amber-50 text-amber-900 ring-amber-200";
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1", tone, className)}>
      {leaseStatusLabel(status)}
    </span>
  );
}

const LINE_STATE_UI = {
  credited: { label: "Credited", icon: CheckCircle2, cls: "text-emerald-700" },
  due: { label: "Due", icon: Clock3, cls: "text-amber-700" },
  upcoming: { label: "Upcoming", icon: CircleDashed, cls: "text-[#8b7d80]" },
  cancelled: { label: "Cancelled", icon: XCircle, cls: "text-[#a39598]" },
} as const;

/** Bonus schedule table used on the lease detail page and the start-lease preview. */
export function LeaseScheduleTable({
  lines,
  today,
  onCredit,
  creditingLineId,
  canCredit,
  compact,
}: {
  lines: GoldLeaseLine[];
  today: string;
  onCredit?: (line: GoldLeaseLine) => void;
  creditingLineId?: string | null;
  canCredit?: boolean;
  compact?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#eadfda]">
      <table className="w-full min-w-[36rem] text-sm">
        <caption className="sr-only">Bonus schedule</caption>
        <thead className="bg-[#fbf8f6] text-left text-xs uppercase tracking-wide text-[#8b7d80]">
          <tr>
            <th scope="col" className="px-3 py-2 font-semibold">#</th>
            <th scope="col" className="px-3 py-2 font-semibold">Due</th>
            <th scope="col" className="px-3 py-2 font-semibold">Covers</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">Amount</th>
            {!compact ? <th scope="col" className="px-3 py-2 font-semibold">Status</th> : null}
            {!compact && onCredit ? <th scope="col" className="px-3 py-2 text-right font-semibold"><span className="sr-only">Action</span></th> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f1e9e5]">
          {lines.map((line) => {
            const state = leaseLineState(line, today);
            const ui = LINE_STATE_UI[state];
            const Icon = ui.icon;
            return (
              <tr key={line.id ?? `seq-${line.seq}`} className={cn(state === "cancelled" && "text-[#a39598]")}>
                <td className="px-3 py-2.5 tabular-nums text-[#8b7d80]">{line.seq}</td>
                <td className="px-3 py-2.5 font-medium tabular-nums">{formatLeaseDate(line.dueDate)}</td>
                <td className="px-3 py-2.5">
                  <p className={cn(state === "cancelled" && "line-through")}>{formatLeasePeriod(line)}</p>
                  <p className="text-xs text-[#8b7d80]">{leaseLineKindLabel(line)}</p>
                </td>
                <td className={cn("px-3 py-2.5 text-right font-semibold tabular-nums", state === "cancelled" && "line-through")}>
                  {line.amount.amountDisplay}
                </td>
                {!compact ? (
                  <td className="px-3 py-2.5">
                    <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", ui.cls)}>
                      <Icon className="size-3.5" aria-hidden />
                      {ui.label}
                    </span>
                    {state === "credited" && line.creditedDisplay ? (
                      <p className="text-xs text-[#8b7d80]">
                        {line.creditedDisplay}
                        {line.creditRatePerGram ? ` @ ${line.creditRatePerGram.amountDisplay}/g` : ""}
                      </p>
                    ) : null}
                  </td>
                ) : null}
                {!compact && onCredit ? (
                  <td className="px-3 py-2.5 text-right">
                    {state === "due" && canCredit && line.id ? (
                      <Button
                        size="sm"
                        onClick={() => onCredit(line)}
                        disabled={creditingLineId === line.id}
                      >
                        Credit
                      </Button>
                    ) : state === "upcoming" && canCredit ? (
                      <span className="text-xs text-[#a39598]" title={`Can be credited from ${formatLeaseDate(line.dueDate)}`}>
                        From {formatLeaseDate(line.dueDate)}
                      </span>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
