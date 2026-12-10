"use client";

import { cn } from "@/lib/utils";
import { customerMetalRateCells } from "@/src/lib/customer-metal-rates";
import { useGetCustomerDigitalMetalsRatesQuery } from "@/src/store/api/customer-api";

/** Today's digital gold & silver prices, for every customer whether or not they hold metal. */
export function CustomerMetalRates({ enabled = true, className }: { enabled?: boolean; className?: string }) {
  const rates = useGetCustomerDigitalMetalsRatesQuery(undefined, {
    skip: !enabled,
    pollingInterval: 60_000,
    refetchOnMountOrArgChange: true,
  });
  const cells = enabled ? customerMetalRateCells(rates.data?.items) : [];
  if (!cells.length) return null;
  return (
    <section
      aria-label="Today's digital gold and silver rates"
      data-testid="customer-metal-rates"
      className={cn("flex divide-x divide-[var(--ck-line-soft)] rounded-[0.9rem] border border-[var(--ck-line)] bg-white", className)}
    >
      {cells.map((cell) => (
        <div key={cell.metal} className="min-w-0 flex-1 px-3 py-2">
          <p className="truncate text-[0.66rem] font-medium text-[var(--ck-muted)]">{cell.label} / g</p>
          <dl className="mt-0.5 space-y-0.5 text-[0.8rem] tabular-nums">
            {([["Buy", cell.buy], ["Sell", cell.sell]] as const).map(([side, value]) => (
              <div key={side} className="flex items-baseline justify-between gap-2">
                <dt className="text-[0.7rem] text-[var(--ck-muted)]">{side}</dt>
                <dd className="truncate font-semibold text-[var(--ck-ink)]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}
