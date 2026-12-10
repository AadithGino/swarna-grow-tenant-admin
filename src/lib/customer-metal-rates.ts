import { formatInrFromPaise } from "@/src/lib/digital-metals-display";

export type CustomerMetalRate = {
  metal: "GOLD" | "SILVER";
  finenessPpm: number;
  buyRatePerGramPaise: number | null;
  sellRatePerGramPaise: number | null;
  effectiveAt: string | null;
  status: "OK" | "STALE_RATE" | "RATE_UNAVAILABLE";
};

export type CustomerMetalRateCell = { metal: "GOLD" | "SILVER"; label: string; buy: string; sell: string };

/** Gold first. A price the server won't trade at shows as "—", never as an old number. */
export function customerMetalRateCells(items: CustomerMetalRate[] | undefined): CustomerMetalRateCell[] {
  return (["GOLD", "SILVER"] as const).flatMap((metal) => {
    const row = items?.find((item) => item.metal === metal);
    if (!row) return [];
    return [{
      metal,
      label: metal === "GOLD" ? "24K gold" : "Silver",
      buy: formatInrFromPaise(row.buyRatePerGramPaise),
      sell: formatInrFromPaise(row.sellRatePerGramPaise),
    }];
  });
}
