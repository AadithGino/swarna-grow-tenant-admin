/**
 * Gold Lease (custom module) — wire types and pure helpers shared by admin and customer screens.
 * Money is `{ amountPaise, amountDisplay }`; gold is a micrograms string; dates are IST "YYYY-MM-DD".
 */

export type GoldLeaseMoney = { amountPaise: number; amountDisplay: string };

export type GoldLeaseStatus = "ACTIVE" | "MATURED" | "CLOSED_EARLY";
export type GoldLeaseLineStatus = "SCHEDULED" | "CREDITED" | "CANCELLED";
export type GoldLeaseLineKind = "STUB_PLUS_MONTH" | "MONTH" | "FINAL_STUB" | "EARLY_CLOSE";

export type GoldLeaseLine = {
  id: string | null;
  seq: number;
  kind: GoldLeaseLineKind;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  stubDays: number;
  amount: GoldLeaseMoney;
  status: GoldLeaseLineStatus;
  creditedAt: string | null;
  creditedUg: string | null;
  creditedDisplay: string | null;
  creditRatePerGram: GoldLeaseMoney | null;
  remarks?: string;
  cancelledAt?: string | null;
};

export type GoldLeaseCustomerRef = {
  id: string;
  name?: string;
  mobile?: string;
  customerNumber?: string;
  branchId?: string | null;
};

export type GoldLeaseSummary = {
  id: string;
  leaseNumber: string;
  status: GoldLeaseStatus;
  customerId: string;
  branchId: string | null;
  metal: string;
  finenessPpm: number;
  quantityUg: string;
  quantityDisplay: string;
  leaseValue: GoldLeaseMoney;
  buyRatePerGram: GoldLeaseMoney;
  monthlyBonus: GoldLeaseMoney;
  monthlyPercent: string;
  termMonths: number;
  startDate: string;
  maturityDate: string;
  daysToMaturity: number;
  progress: { monthsElapsed: number; termMonths: number; percent: number };
  bonusScheduled: GoldLeaseMoney;
  bonusCredited: GoldLeaseMoney;
  bonusCreditedUg: string;
  bonusCreditedDisplay: string;
  bonusPending: GoldLeaseMoney;
  dueUnpaidCount: number;
  nextReturn: { lineId: string | null; dueDate: string; amount: GoldLeaseMoney } | null;
  channel: "ADMIN" | "CUSTOMER_APP";
  canCloseEarly: boolean;
  endedOn: string | null;
  closedAt: string | null;
  closeReason: string;
  releasedAt: string | null;
  remarks: string;
  createdAt: string | null;
  customer?: GoldLeaseCustomerRef | null;
};

export type GoldLeaseDetail = GoldLeaseSummary & { schedule: GoldLeaseLine[] };

export type GoldLeaseQuote = {
  quantityUg: string;
  quantityDisplay: string;
  availableUg: string;
  rateVersionId: string;
  buyRatePerGram: GoldLeaseMoney;
  leaseValue: GoldLeaseMoney;
  monthlyBonus: GoldLeaseMoney;
  monthlyPercent: string;
  termMonths: number;
  startDate: string;
  maturityDate: string;
  totalBonus: GoldLeaseMoney;
  payAccruedOnEarlyClose: boolean;
  schedule: GoldLeaseLine[];
  terms: { version: string };
};

export type GoldLeaseCloseQuote = {
  closeDate: string;
  atMaturity: boolean;
  releaseQuantityUg: string;
  releaseQuantityDisplay: string;
  finalBonus: GoldLeaseMoney | null;
  finalBonusDays: number;
  cancelledLines: number;
  cancelledBonus?: GoldLeaseMoney;
  unpaidDueLines: GoldLeaseLine[];
};

export type GoldLeaseSettings = {
  termMonths: number;
  minQuantityUg: string;
  minQuantityDisplay: string;
  monthlyBps: number;
  monthlyPercent: string;
  payAccruedOnEarlyClose: boolean;
  customerSelfServe: boolean;
  terms: { version: string; text: string };
  version: number;
};

export type GoldLeaseAdminSummary = {
  today: string;
  activeCount: number;
  lockedUg: string;
  lockedDisplay: string;
  activeValue: GoldLeaseMoney;
  dueCount: number;
  dueAmount: GoldLeaseMoney;
  maturingIn30Days: number;
};

export type GoldLeaseReturnDueRow = GoldLeaseLine & {
  isDue: boolean;
  estimatedUg: string | null;
  estimatedDisplay: string | null;
  lease: {
    id: string;
    leaseNumber: string;
    status: GoldLeaseStatus;
    quantityUg: string;
    quantityDisplay: string;
    maturityDate: string;
  } | null;
  customer: GoldLeaseCustomerRef | null;
};

export type GoldLeaseReturnsDueMeta = {
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
  upTo: string;
  today: string;
  totalCount: number;
  totalAmount: GoldLeaseMoney;
  buyRatePerGram: GoldLeaseMoney | null;
  rateVersionId: string | null;
  rateReady: boolean;
};

export type GoldLeaseCustomerOverview = {
  canStart: boolean;
  settings: GoldLeaseSettings;
  availableUg: string;
  availableDisplay: string;
  heldUg: string;
  leases: GoldLeaseSummary[];
};

export type GoldLeaseCapability = {
  enabled: boolean;
  canStart: boolean;
  selfServe?: boolean;
  termMonths?: number;
  minQuantityUg?: string;
  minQuantityDisplay?: string;
  monthlyPercent?: string;
  payAccruedOnEarlyClose?: boolean;
  availableUg?: string;
  availableDisplay?: string;
  lockedForLeaseUg?: string;
  buyRatePerGram?: GoldLeaseMoney | null;
  terms?: { version: string; text: string };
  blockers: { code: string; message: string }[];
};

const UG_PER_G = 1_000_000;

/**
 * Parse a grams input ("10", "10.5", "10.125") into micrograms using string maths only,
 * so 0.1 + 0.2 style float errors can never change the quantity. Max 3 decimals (milligrams).
 * Returns null for anything that is not a plain positive decimal.
 */
export function gramsInputToUg(input: string): number | null {
  const value = input.trim();
  const m = /^(\d{1,7})(?:\.(\d{0,3}))?$/.exec(value);
  if (!m) return null;
  const whole = Number(m[1]);
  const fraction = Number((m[2] ?? "").padEnd(3, "0"));
  const ug = whole * UG_PER_G + fraction * 1_000;
  return Number.isSafeInteger(ug) && ug > 0 ? ug : null;
}

/** Micrograms → "10.000 g" (always 3 decimals, truncated — never rounds gold up). */
export function formatLeaseGrams(ug: string | number | null | undefined): string {
  if (ug == null || ug === "") return "—";
  const n = Number(ug);
  if (!Number.isFinite(n)) return "—";
  const whole = Math.trunc(n / UG_PER_G);
  const mg = Math.trunc(Math.abs(n % UG_PER_G) / 1_000);
  return `${whole.toLocaleString("en-IN")}.${String(mg).padStart(3, "0")} g`;
}

/** Micrograms → grams input string ("2.450") for prefilling inputs. */
export function ugToGramsInput(ug: string | number): string {
  const n = Math.max(0, Math.trunc(Number(ug) || 0));
  const whole = Math.trunc(n / UG_PER_G);
  const mg = Math.trunc((n % UG_PER_G) / 1_000);
  return mg ? `${whole}.${String(mg).padStart(3, "0")}`.replace(/0+$/, "") : String(whole);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-02-01" → "1 Feb 2027" without any time-zone conversion. */
export function formatLeaseDate(date: string | null | undefined): string {
  if (!date) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** Day before an exclusive period end, for "15 Dec – 31 Jan" labels. */
function dayBefore(date: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d) - 86_400_000);
  return t.toISOString().slice(0, 10);
}

export function formatLeasePeriod(line: Pick<GoldLeaseLine, "periodStart" | "periodEnd">): string {
  const end = dayBefore(line.periodEnd);
  const short = (s: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : s;
  };
  return line.periodStart === end ? short(line.periodStart) : `${short(line.periodStart)} – ${short(end)}`;
}

export function leaseLineKindLabel(line: Pick<GoldLeaseLine, "kind" | "stubDays">): string {
  switch (line.kind) {
    case "STUB_PLUS_MONTH":
      return `First bonus (month + ${line.stubDays} day${line.stubDays === 1 ? "" : "s"})`;
    case "MONTH":
      return "Monthly bonus";
    case "FINAL_STUB":
      return `Final bonus (${line.stubDays} day${line.stubDays === 1 ? "" : "s"})`;
    case "EARLY_CLOSE":
      return `Early-close bonus (${line.stubDays} day${line.stubDays === 1 ? "" : "s"})`;
    default:
      return "Bonus";
  }
}

export function leaseStatusLabel(status: string): string {
  if (status === "ACTIVE") return "Active";
  if (status === "MATURED") return "Matured";
  if (status === "CLOSED_EARLY") return "Closed early";
  return status;
}

export type LeaseLineDisplayState = "credited" | "due" | "upcoming" | "cancelled";

export function leaseLineState(line: Pick<GoldLeaseLine, "status" | "dueDate">, today: string): LeaseLineDisplayState {
  if (line.status === "CREDITED") return "credited";
  if (line.status === "CANCELLED") return "cancelled";
  return line.dueDate <= today ? "due" : "upcoming";
}

/** Error codes from the lease API mapped to plain sentences. */
export function leaseErrorMessage(code: string | undefined, fallback: string): string {
  switch (code) {
    case "GOLD_LEASE_DISABLED":
      return "Gold Lease is not available.";
    case "LEASE_SELF_SERVE_DISABLED":
      return "Please visit the store to start a gold lease.";
    case "LEASE_BELOW_MINIMUM":
      return fallback;
    case "INSUFFICIENT_AVAILABLE_UG":
      return "Not enough available gold for this lease.";
    case "LEASE_RATE_CHANGED":
      return "The gold rate changed. Review the updated amounts and confirm again.";
    case "LEASE_TERMS_NOT_ACCEPTED":
      return "Please accept the latest lease terms.";
    case "DIGITAL_METALS_RISK_HOLD":
      return "This account needs a store visit before starting a lease.";
    case "LEASE_NOT_ACTIVE":
      return "This lease has already ended.";
    case "LEASE_LINE_NOT_DUE":
      return fallback;
    case "LEASE_LINE_ALREADY_CREDITED":
      return "This bonus is already credited.";
    case "LEASE_LINE_CANCELLED":
      return "This bonus was cancelled when the lease closed early.";
    case "STALE_RATE":
    case "RATE_MISSING":
    case "RATE_FUTURE":
      return "Publish today's gold rate first.";
    default:
      return fallback;
  }
}
