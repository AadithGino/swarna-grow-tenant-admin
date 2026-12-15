/** "Update from the AKGSMA board" settings and status, as returned by /admin/gold-rate/auto and /admin/ecommerce/gold-rates/auto. */

export type AutoRateSectionKey = "scheme" | "ecommerce";

export type AutoRateAdjustmentType = "NONE" | "PERCENT" | "PER_GRAM";

export interface AutoRateAdjustment {
  type: AutoRateAdjustmentType;
  /** Basis points (100 = 1%), positive adds and negative takes off. */
  bps: number;
  /** Paise per gram, positive adds and negative takes off. */
  paisePerGram: number;
}

export interface AutoRateSectionSettings {
  enabled: boolean;
  notify: boolean;
  adjustment: AutoRateAdjustment;
  /** Store only: purities to follow (18K, 22K). */
  purities?: string[];
}

export interface AutoRateBoard {
  source: string;
  rateDate: string;
  fetchedAt: string;
  gold22kPerGramRupees: number | null;
  gold18kPerGramRupees: number | null;
  isToday: boolean;
  usable: boolean;
  unusableReason: string | null;
}

export interface AutoRatePreview {
  purity: string;
  boardPerGramRupees: number | null;
  ratePerGramPaise: number | null;
}

export interface AutoRateLast {
  ratePerGramPaise: number;
  marketRatePerGramPaise: number | null;
  appliedAt: string;
  effectiveDate: string;
}

export interface AutoRatesState {
  settings: { scheme: AutoRateSectionSettings; ecommerce: AutoRateSectionSettings & { purities: string[] } };
  board: AutoRateBoard | null;
  preview: { scheme: AutoRatePreview | null; ecommerce: AutoRatePreview[] };
  lastAuto: { scheme: AutoRateLast | null; ecommerce: Record<string, AutoRateLast | null> };
  unsupported: { ecommerce: string[] };
  /** Present right after saving: what happened when today's board was applied. */
  applied?: { status: string; ratePerGramPaise?: number; purities?: Record<string, { status: string }> } | null;
}

export interface AutoRatePutBody {
  enabled: boolean;
  notify: boolean;
  adjustment: { type: AutoRateAdjustmentType; bps?: number; paisePerGram?: number };
  purities?: string[];
}
