/**
 * Internal record ids look like "dmso_45x3" or "dmbo_7166". Staff only need a
 * short reference they can read out, so we show "#45X3" and keep the full id
 * for hover and copy. Anything that is not an internal id is returned as is.
 */
const INTERNAL_ID = /^[a-z]{2,8}_([A-Za-z0-9]+)$/;

export function isInternalId(value: string) {
  return INTERNAL_ID.test(value);
}

export function shortRef(value: string | null | undefined): string {
  if (!value) return "";
  const m = INTERNAL_ID.exec(value);
  return m ? `#${m[1].toUpperCase()}` : value;
}

/** Replaces internal ids inside a label, e.g. "Digital gold buy dmbo_7166" → "Digital gold buy #7166". */
export function shortRefsInText(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(/\b[a-z]{2,8}_([A-Za-z0-9]+)\b/g, (_, rest: string) => `#${rest.toUpperCase()}`);
}
