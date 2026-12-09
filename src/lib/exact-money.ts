/**
 * Exact money helpers for screens. Amounts are integer paise, gold is integer mg.
 *
 * - Typed rupees: only plain amounts with up to 2 decimals are accepted, so "10.005", "1e3"
 *   or "0x10" are rejected instead of being silently rounded or misread.
 * - Fee and gold previews use integer (BigInt) maths with the same rounding the server uses.
 */

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const HUNDRED = BigInt(100);
const RUPEES_RE = /^(\d*)(?:\.(\d{0,2}))?$/;

/** "1,234.5" → 123450. Returns null for empty, negative, >2 decimals, or anything else. */
export function rupeesInputToPaiseExact(input: string | number | null | undefined): number | null {
  if (input == null) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) return null;
    const scaled = input * 100;
    const paise = Math.round(scaled);
    // A real 2-decimal amount lands within a hair of a whole paisa; 10.005 lands half-way.
    if (Math.abs(scaled - paise) > 1e-6 || !Number.isSafeInteger(paise)) return null;
    return paise;
  }
  const text = input.trim().replace(/[,\s]/g, "");
  const match = RUPEES_RE.exec(text);
  if (!match || (match[1] === "" && !match[2])) return null;
  const paise = BigInt(match[1] || "0") * HUNDRED + BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  return paise > MAX_SAFE ? null : Number(paise);
}

export type ExactRounding = "HALF_UP" | "ROUND_DOWN" | "ROUND_UP";

/** a × b ÷ c for non-negative integers, rounded once, exactly. */
export function mulDivExact(a: number, b: number, c: number, rounding: ExactRounding = "HALF_UP"): number {
  const A = BigInt(Math.trunc(a));
  const B = BigInt(Math.trunc(b));
  const C = BigInt(Math.trunc(c));
  if (C <= ZERO || A < ZERO || B < ZERO) throw new RangeError("mulDivExact needs non-negative inputs and a positive divisor");
  const product = A * B;
  let q = product / C;
  const r = product % C;
  if (r > ZERO && (rounding === "ROUND_UP" || (rounding === "HALF_UP" && r * TWO >= C))) q += ONE;
  if (q > MAX_SAFE) throw new RangeError("Amount too large");
  return Number(q);
}

/** Cancellation fee in paise: captured × bps ÷ 10,000, rounded half-up (as the server does). */
export function bpsFeePaise(capturedPaise: number, feeBps: number): number {
  if (!(capturedPaise > 0) || !(feeBps > 0)) return 0;
  return mulDivExact(capturedPaise, feeBps, 10_000, "HALF_UP");
}

/**
 * Gold a collection will credit: amount × 1000 ÷ rate, then snapped to the plan's precision,
 * both with the plan's rounding mode (mirrors collectionPaymentWeightMg on the server).
 */
export function collectionGoldMg(
  amountPaise: number,
  ratePerGramPaise: number,
  rounding: ExactRounding = "HALF_UP",
  precisionMg = 1,
): number {
  if (!(amountPaise > 0) || !(ratePerGramPaise > 0)) return 0;
  const mg = mulDivExact(amountPaise, 1000, ratePerGramPaise, rounding);
  const step = Math.max(1, Math.trunc(Number(precisionMg) || 1));
  return step <= 1 ? mg : mulDivExact(mg, 1, step, rounding) * step;
}

const GRAMS_RE = /^(\d*)(?:\.(\d{0,3}))?$/;

/** "12.345" g → 12345 mg, exactly. Null for empty, negative or more than 3 decimals. */
export function gramsInputToMgExact(input: string | null | undefined): number | null {
  if (input == null) return null;
  const text = String(input).trim().replace(/[,\s]/g, "");
  const match = GRAMS_RE.exec(text);
  if (!match || (match[1] === "" && !match[2])) return null;
  const mg = BigInt(match[1] || "0") * BigInt(1000) + BigInt((match[2] ?? "").padEnd(3, "0") || "0");
  return mg > MAX_SAFE ? null : Number(mg);
}

/** 250 bps → "2.5"; 1000 → "10". For filling a percent input from stored basis points. */
export function bpsToPercentText(bps: number | null | undefined): string {
  if (bps == null || !Number.isFinite(bps)) return "";
  const whole = Math.trunc(bps / 100);
  const frac = Math.abs(bps % 100);
  return frac ? `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}` : String(whole);
}
