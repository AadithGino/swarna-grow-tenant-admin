import { rupeesInputToPaiseExact } from "@/src/lib/exact-money";
/** Customer/staff-facing formatting — API stays in paise / micrograms. */

export function formatDeliveryAddressSnapshot(snapshot: Record<string, unknown> | null | undefined): string {
  if (!snapshot) return "";
  const parts = [
    snapshot.recipientName,
    snapshot.line1,
    snapshot.line2,
    [snapshot.city, snapshot.state, snapshot.pincode].filter(Boolean).join(", "),
  ]
    .map((p) => (p == null ? "" : String(p).trim()))
    .filter(Boolean);
  return parts.join(" · ");
}

export function ugToGramsDisplay(ug: number | string): string {
  // Exact, one rule everywhere: grams to the milligram (3 decimals), plus a 4th decimal only
  // when the amount really has one (0.6377 g). Same column, same shape: 0.500 g, 1.275 g, 50.000 g.
  const n = Number(ug);
  if (!Number.isFinite(n)) return "—";
  const sign = n < 0 ? "-" : "";
  const abs = Math.round(Math.abs(n));
  const whole = Math.floor(abs / 1_000_000);
  const frac = String(abs % 1_000_000).padStart(6, "0");
  const four = frac.slice(0, 4);
  const shown = four.endsWith("0") ? four.slice(0, 3) : four;
  return `${sign}${whole.toLocaleString("en-IN")}.${shown} g`;
}

export function paiseToRupeeInput(paise: number | string | null | undefined): string {
  if (paise == null || paise === "") return "";
  const p = Number(paise);
  if (!Number.isFinite(p)) return "";
  return String(p / 100);
}

/** Exact: plain rupees with up to 2 decimals, else null (never guesses at "10.005" or "1e3"). */
export function rupeeInputToPaise(input: string): number | null {
  return rupeesInputToPaiseExact(input);
}

export function formatInrFromPaise(paise: number | null | undefined): string {
  if (paise == null || !Number.isFinite(Number(paise))) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(paise) / 100);
}

export function formatInrPerGramFromPaise(paise: number | null | undefined): string {
  const formatted = formatInrFromPaise(paise);
  return formatted === "—" ? formatted : `${formatted}/g`;
}

export function purityLabel(finenessPpm: number): string {
  if (finenessPpm >= 999_000) return "99.9%";
  return `${(finenessPpm / 10_000).toFixed(2)}%`;
}
