/** UI rupees/grams ↔ API paise/micrograms (integer storage unchanged). */
import { rupeesInputToPaiseExact } from "@/src/lib/exact-money";

const UG_PER_G = 1_000_000;

export function rupeesToPaise(rupees: number | string): number {
  const paise = rupeesInputToPaiseExact(rupees);
  if (paise == null) throw new Error("Enter a rupee amount with at most 2 decimal places");
  return paise;
}

export function paiseToRupeesNumber(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatRupeesFromPaise(paise: number): string {
  return `₹${paiseToRupeesNumber(paise).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function gramsToUg(grams: number | string): number {
  const n = typeof grams === "number" ? grams : Number(String(grams).trim());
  if (!Number.isFinite(n)) throw new Error("quantityGrams must be finite");
  return Math.round(n * UG_PER_G);
}

export function ugToGramsNumber(ug: number): number {
  return Number(ug) / UG_PER_G;
}

export function formatGramsFromUg(ug: number | string): string {
  const g = ugToGramsNumber(Number(ug));
  if (!Number.isFinite(g)) return "—";
  if (g >= 1000) return `${(g / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} kg`;
  return `${g.toLocaleString("en-IN", { maximumFractionDigits: 6 })} g`;
}
