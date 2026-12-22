"use client";

import type { DigitalMetalsAdminReportKey } from "@/src/types/admin-report";

const DEFINITIONS: Record<DigitalMetalsAdminReportKey, { title: string; lines: string[] }> = {
  DIGITAL_METALS_TRADING: {
    title: "trading & collections",
    lines: [
      "Buy collections: credited buy orders whose creditedAt falls in the selected period.",
      "Sell settlements: sells that were executed or opened as payable, using executedAt in the period.",
      "Net inflow: buy collections minus sell settlements.",
      "Gold and silver grams are shown separately and are never added together.",
      "Open sell payables are a live unpaid balance, not limited to the selected period.",
    ],
  },
  DIGITAL_METALS_ORDERS: {
    title: "orders",
    lines: [
      "Counts buy and sell orders whose createdAt falls in the selected period, by current status.",
      "Buy amount is the order payable. Sell amount is the settlement due to the customer.",
      "Counter buys are trades placed by staff. App buys are placed by the customer.",
    ],
  },
  DIGITAL_METALS_HOLDINGS: {
    title: "holdings & liability",
    lines: [
      "This is a live wallet snapshot. The date range does not change the holdings.",
      "Held, reserved, and available weights come from customer wallets.",
      "Liability values held weight at the current customer sell rate.",
      "Gold and silver are listed separately.",
    ],
  },
  DIGITAL_METALS_REDEMPTION: {
    title: "redemption",
    lines: [
      "Counts redemption orders whose createdAt falls in the selected period.",
      "Charges are the making, delivery, and tax amounts on those orders.",
      "Gold and silver handed over count only completed redemptions, and stay separate.",
    ],
  },
};

export function DigitalMetalsReportDefinitions({
  reportKey,
}: {
  reportKey: DigitalMetalsAdminReportKey;
}) {
  const block = DEFINITIONS[reportKey];
  return (
    <details className="group rounded-xl border border-[#e4d7d2] bg-[#faf7f5] px-4 py-3 text-sm text-[#5c4a50]">
      <summary className="cursor-pointer font-semibold text-[#28161a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--wine)]">
        How {block.title} is calculated
      </summary>
      <ul className="mt-3 list-disc space-y-1.5 border-t border-[#eaded9] pt-3 pl-5 leading-6">
        {block.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}
