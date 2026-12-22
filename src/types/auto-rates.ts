/** Automatic rate settings from AKGSMA or Nebula, as returned by the /auto endpoints. */

export type AutoRateSectionKey = "scheme" | "ecommerce" | "digitalMetals";

export type AutoRateAdjustmentType = "NONE" | "PERCENT" | "PER_GRAM";
export type AutoRateSource = "AKGSMA" | "NEBULA";
export type AutoRateInterval =
  | "EVERY_10_MIN"
  | "EVERY_30_MIN"
  | "HOURLY"
  | "EVERY_6_HOURS"
  | "EVERY_12_HOURS"
  | "DAILY";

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
  source: AutoRateSource;
  interval: AutoRateInterval;
  adjustment: AutoRateAdjustment;
  /** Store only: purities to follow (18K, 22K, and 24K when the source is Nebula). */
  purities?: string[];
}

export interface DigitalMetalsAutoRateSettings {
  enabled: boolean;
  interval: AutoRateInterval;
  buyAdjustment: AutoRateAdjustment;
  sellAdjustment: AutoRateAdjustment;
}

export interface AutoRateBoard {
  source: string;
  city?: string | null;
  rateDate: string;
  fetchedAt: string;
  gold24kPerGramRupees?: number | null;
  gold22kPerGramRupees: number | null;
  gold18kPerGramRupees: number | null;
  isToday: boolean;
  usable: boolean;
  unusableReason: string | null;
  stale?: boolean;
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
  source?: string | null;
}

export interface AutoRatesState {
  settings: {
    city: string;
    scheme: AutoRateSectionSettings;
    ecommerce: AutoRateSectionSettings & { purities: string[] };
    digitalMetals: DigitalMetalsAutoRateSettings;
  };
  cities?: string[];
  nebulaConfigured?: boolean;
  board: AutoRateBoard | null;
  boards?: { akgsma: AutoRateBoard | null; nebula: AutoRateBoard | null };
  preview: {
    scheme: AutoRatePreview | null;
    ecommerce: AutoRatePreview[];
    digitalMetals?: {
      gold24kPerGramRupees: number | null;
      buyRatePerGramPaise: number | null;
      sellRatePerGramPaise: number | null;
    } | null;
  };
  lastAuto: {
    scheme: AutoRateLast | null;
    ecommerce: Record<string, AutoRateLast | null>;
    digitalMetals?: {
      customerBuyRatePerGramPaise: number;
      customerSellRatePerGramPaise: number;
      appliedAt: string;
    } | null;
  };
  unsupported: { ecommerce: string[] };
  /** Present right after saving: what happened when today's board was applied. */
  applied?: {
    status: string;
    ratePerGramPaise?: number;
    purities?: Record<string, { status: string }>;
    customerBuyRatePerGramPaise?: number;
    customerSellRatePerGramPaise?: number;
  } | null;
}

export interface AutoRatePutBody {
  enabled: boolean;
  notify: boolean;
  adjustment: { type: AutoRateAdjustmentType; bps?: number; paisePerGram?: number };
  purities?: string[];
  source?: AutoRateSource;
  interval?: AutoRateInterval;
  city?: string;
}

export interface DigitalMetalsAutoRatePutBody {
  enabled: boolean;
  interval?: AutoRateInterval;
  city?: string;
  buyAdjustment: { type: AutoRateAdjustmentType; bps?: number; paisePerGram?: number };
  sellAdjustment: { type: AutoRateAdjustmentType; bps?: number; paisePerGram?: number };
}
