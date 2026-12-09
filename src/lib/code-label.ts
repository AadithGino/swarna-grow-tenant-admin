const KEEP_UPPER = new Set(["KYC", "COD", "GST", "UPI", "SLA", "ID", "HSN", "SAC", "IFSC", "OTP", "PAN", "SKU", "UTR", "IGST", "CGST", "SGST", "API", "POS", "EMI", "NEFT", "RTGS", "IMPS", "SMS", "CSV", "PDF", "IP"]);

/** "PAYMENT_RECORDED" → "Payment recorded"; "KYC_REVIEWED" → "KYC reviewed". Leaves normal text alone. */
export function codeLabel(value: string | null | undefined): string {
  if (!value) return "";
  const text = String(value).trim();
  if (!/^[A-Z0-9_\-. ]+$/.test(text) || !/[A-Z]/.test(text)) return text;
  const words = text.split(/[_\-. ]+/).filter(Boolean);
  return words
    .map((w, i) => {
      if (KEEP_UPPER.has(w)) return w;
      const lower = w.toLowerCase();
      return i === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
    })
    .join(" ");
}
