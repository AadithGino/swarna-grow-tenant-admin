/**
 * Business & GST helpers. UI only: the page writes the same rates, HSN
 * mappings and checkout component lines an accountant would type today,
 * through the existing settings endpoints. Nothing new is stored; the
 * preset is recognised from the saved values.
 */

/** GST state codes (first two digits of a GSTIN). */
export const GST_STATE_CODES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

export const INDIAN_STATES = Array.from(new Set(Object.values(GST_STATE_CODES))).sort();

const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function normaliseGstin(value: string) {
  return value.replace(/\s+/g, "").toUpperCase().slice(0, 15);
}

/** Plain-words problem with a GSTIN, or null when it looks right. Empty is allowed. */
export function gstinProblem(value: string): string | null {
  const v = normaliseGstin(value);
  if (!v) return null;
  if (v.length < 15) return `A GSTIN has 15 characters. This one has ${v.length}.`;
  if (!GSTIN_PATTERN.test(v)) return "This doesn't look like a GSTIN. Check it against your GST certificate.";
  if (!GST_STATE_CODES[v.slice(0, 2)]) return "The first two digits aren't a known state code.";
  return null;
}

/** "32ABCDE1234F1Z5" → "Kerala". */
export function stateFromGstin(value: string): string | null {
  const v = normaliseGstin(value);
  if (v.length < 2) return null;
  return GST_STATE_CODES[v.slice(0, 2)] ?? null;
}

/* ---------------------------------------------------------------- preset */

export type PresetTaxType = {
  code: string;
  label: string;
  rateBps: number;
  hsn: string;
  usedFor: string;
};

/** Standard GST for a jeweller: 3% on the full value, with the right HSN per kind of item. */
export const STANDARD_TAX_TYPES: PresetTaxType[] = [
  { code: "JEWELLERY", label: "Jewellery (3%)", rateBps: 300, hsn: "7113", usedFor: "Rings, chains, bangles and other jewellery" },
  { code: "GOLD_COIN_BAR", label: "Gold coins & bars (3%)", rateBps: 300, hsn: "7108", usedFor: "Gold coins and bars" },
  { code: "SILVER_COIN_BAR", label: "Silver coins & bars (3%)", rateBps: 300, hsn: "7106", usedFor: "Silver coins and bars" },
];

export const STANDARD_DEFAULT_CLASSIFICATION = "JEWELLERY";

export const STANDARD_INTRA_LINES = [
  { componentKey: "CGST", label: "CGST", rateBps: 150 },
  { componentKey: "SGST", label: "SGST", rateBps: 150 },
];
export const STANDARD_INTER_LINES = [{ componentKey: "IGST", label: "IGST", rateBps: 300 }];

type TaxRate = { code: string; label?: string; rateBps: number; active?: boolean };
type HsnRow = { classification: string; hsnSacCode: string; hsnSacType: "HSN" | "SAC" };
type ComponentLine = { componentKey?: string; label?: string; rateBps?: number | string };
type ComponentRule = { supplyCase?: string; componentLines?: ComponentLine[] };

export type TaxSetupState = "NOT_SET" | "STANDARD" | "CUSTOM";

function linesMatch(actual: ComponentLine[] | undefined, expected: { componentKey: string; rateBps: number }[]) {
  if (!actual || actual.length !== expected.length) return false;
  return expected.every((e) =>
    actual.some((a) => String(a.componentKey ?? "").toUpperCase() === e.componentKey && Number(a.rateBps) === e.rateBps),
  );
}

/** Works out which setup the saved store tax settings correspond to. */
export function detectTaxSetup(input: {
  rates?: TaxRate[];
  hsnSacMappings?: HsnRow[];
  checkoutTaxConfig?: { presentation?: string; componentRules?: ComponentRule[] } | null;
}): TaxSetupState {
  const rates = input.rates ?? [];
  const hsn = input.hsnSacMappings ?? [];
  const cfg = input.checkoutTaxConfig ?? {};
  const rules = cfg.componentRules ?? [];
  const nothing = !rates.length && !hsn.length && (!cfg.presentation || cfg.presentation === "UNCONFIGURED") && !rules.length;
  if (nothing) return "NOT_SET";
  const presetOk = STANDARD_TAX_TYPES.every((t) => {
    const r = rates.find((x) => x.code === t.code);
    const m = hsn.find((x) => x.classification === t.code);
    return r && r.active !== false && Number(r.rateBps) === t.rateBps && m && m.hsnSacCode === t.hsn;
  });
  const intra = rules.find((r) => r.supplyCase === "INTRA_STATE")?.componentLines;
  const inter = rules.find((r) => r.supplyCase === "INTER_STATE")?.componentLines;
  const linesOk =
    cfg.presentation === "ACCOUNTANT_COMPONENT_APPROVED" && linesMatch(intra, STANDARD_INTRA_LINES) && linesMatch(inter, STANDARD_INTER_LINES);
  return presetOk && linesOk ? "STANDARD" : "CUSTOM";
}

/**
 * Merges the standard tax types into the existing rates and HSN rows.
 * Codes already used by products are kept, so nothing that exists breaks.
 */
export function mergeStandardTaxSettings(rates: TaxRate[], hsn: HsnRow[]) {
  const presetCodes = new Set(STANDARD_TAX_TYPES.map((t) => t.code));
  const keptRates = rates.filter((r) => !presetCodes.has(r.code));
  const keptHsn = hsn.filter((m) => !presetCodes.has(m.classification));
  return {
    rates: [
      ...STANDARD_TAX_TYPES.map((t) => ({ code: t.code, label: t.label, rateBps: t.rateBps, active: true })),
      ...keptRates,
    ],
    hsnSacMappings: [
      ...STANDARD_TAX_TYPES.map((t) => ({ classification: t.code, hsnSacCode: t.hsn, hsnSacType: "HSN" as const })),
      ...keptHsn,
    ],
    defaultClassification: STANDARD_DEFAULT_CLASSIFICATION,
  };
}

/** The sign-off fields checkout needs, filled with the owner's confirmation. */
export function ownerSignOff(ownerName: string | null | undefined, now = new Date()) {
  const who = ownerName?.trim() || "the owner";
  return {
    accountantSignOffReference: `Confirmed by ${who} in Swarna Grow`,
    accountantApprovedAt: now.toISOString(),
  };
}

/* --------------------------------------------------------- invoice preview */

export type PreviewLine = { label: string; paise: bigint };

/** bps of an amount in paise, rounded half up to the paisa. Exact (BigInt). */
export function bpsOfPaise(paise: bigint, bps: number): bigint {
  const n = paise * BigInt(bps);
  const d = BigInt(10000);
  return (n + d / BigInt(2)) / d;
}

/** Tax lines on a sample bill: gold value + making, same state or other state. */
export function invoicePreview(input: { goldPaise: bigint; makingPaise: bigint; sameState: boolean }) {
  const taxable = input.goldPaise + input.makingPaise;
  const lines: PreviewLine[] = (input.sameState ? STANDARD_INTRA_LINES : STANDARD_INTER_LINES).map((l) => ({
    label: `${l.label} ${(l.rateBps / 100).toString()}%`,
    paise: bpsOfPaise(taxable, l.rateBps),
  }));
  const tax = lines.reduce((sum, l) => sum + l.paise, BigInt(0));
  return { taxable, lines, tax, total: taxable + tax };
}

export function formatPaise(paise: bigint) {
  const neg = paise < BigInt(0);
  const abs = neg ? -paise : paise;
  const rupees = abs / BigInt(100);
  const p = (abs % BigInt(100)).toString().padStart(2, "0");
  const grouped = Number(rupees).toLocaleString("en-IN");
  return `${neg ? "−" : ""}₹${grouped}${p === "00" ? "" : `.${p}`}`;
}
