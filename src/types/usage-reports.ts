/** PhonePe details on a payment row (null for cash and other offline payments). */
export type PaymentGateway = {
  provider: "PHONEPE";
  /** "MAIN" or "branch:<branchId>:<accountId>". */
  accountKey: string;
  accountLabel: string;
  merchantOrderId: string | null;
  transactionId: string | null;
  instrument: string | null;
  failureReason: { code: string; label: string } | null;
};

export type ReportAlert = { code: string; message: string; tenantId?: string | null; name?: string };

export type OnlineCounts = {
  attempts: number;
  success: number;
  failed: number;
  pending: number;
  collectedPaise: number;
  /** Success among finished attempts (success + failed), in %; null when none finished. */
  successRate: number | null;
};

export type OnlinePaymentsSummary = {
  range: { from: string; to: string };
  totals: OnlineCounts;
  bySource: Array<OnlineCounts & { source: "APP" | "LINK" | "STORE"; label: string }>;
  byAccount: Array<OnlineCounts & { accountKey: string; label: string }>;
  daily: Array<OnlineCounts & { day: string }>;
  failureReasons: Array<{ code: string; label: string; count: number }>;
  stuckPending: { count: number; olderThanMinutes: number };
  webhooks: { signatureFailed: number; failed: number };
  alerts: ReportAlert[];
};

export type OtpCounts = {
  requested: number;
  sent: number;
  reused: number;
  failed: number;
  blocked: number;
  verified: number;
  wrongAttempts: number;
  /** Codes entered correctly / codes delivered, in %; null when none delivered. */
  verifiedRate: number | null;
};

export type OtpPayer = "TENANT" | "PLATFORM" | "NONE";

export type OtpUsage = {
  range: { from: string; to: string };
  totals: OtpCounts;
  byPurpose: Array<OtpCounts & { purpose: string; label: string }>;
  byPayer: Array<OtpCounts & { payer: OtpPayer }>;
  daily: Array<OtpCounts & { day: string }>;
  /** Whose SMS account this jeweller's OTPs go out on. */
  smsAccount?: "OWN" | "PLATFORM" | "NONE";
  alerts: ReportAlert[];
};

export type OtpEventStatus =
  | "VERIFIED"
  | "WAITING"
  | "NOT_USED"
  | "TOO_MANY_WRONG"
  | "RATE_LIMITED"
  | "COOLDOWN"
  | "FAILED"
  | "NOT_CONFIGURED"
  | "ERROR";

export type OtpEventRow = {
  id: string;
  at: string;
  mobile: string | null;
  purpose: string;
  purposeLabel: string;
  payer: OtpPayer;
  outcome: string;
  status: OtpEventStatus;
  wrongAttempts: number;
  verifiedAt: string | null;
};

export type OtpEventsPage = { items: OtpEventRow[]; nextCursor: string | null };

export type PlatformOnlinePayments = {
  range: { from: string; to: string };
  totals: OnlineCounts;
  daily: Array<OnlineCounts & { day: string }>;
  tenants: Array<OnlineCounts & {
    tenantId: string;
    name: string;
    tenantCode: string | null;
    webhooks: { signatureFailed: number; failed: number };
    alerts: ReportAlert[];
  }>;
  alerts: ReportAlert[];
};

export type PlatformOtpUsage = OtpUsage & {
  estimatedPlatformCostPaise: number | null;
  costPerSmsPaise: number | null;
  tenants: Array<OtpCounts & {
    tenantId: string | null;
    name: string;
    tenantCode: string | null;
    sentOnPlatformAccount: number;
    sentOnOwnAccount: number;
    alerts: ReportAlert[];
  }>;
};

/** Admin panel white-labelling, switched on per jeweller by the platform. */
export type TenantBrandingTheme =
  | { enabled: false }
  | {
      enabled: true;
      displayName: string | null;
      /** Short-lived signed link; null when the shop has no logo. */
      logoUrl: string | null;
      primaryColor: string;
      accentColor: string;
      revision: number;
    };

/** Platform tenant detail: the switch and whether the shop has set its branding up. */
export type TenantCustomBrandingSummary = {
  enabled: boolean;
  updatedAt: string | null;
  hasLogo: boolean;
  hasColours: boolean;
  displayName: string | null;
  primaryColor: string;
  accentColor: string;
  /** Signed link for the preview; null when there's no logo. */
  logoUrl?: string | null;
};

export type StaffNotificationType =
  | "SUPPORT_TICKET_NEW"
  | "SUPPORT_TICKET_REPLY"
  | "ONLINE_PAYMENT_RECEIVED"
  | "STORE_ORDER_PAID"
  | "KYC_SUBMITTED"
  | "REDEMPTION_REQUESTED"
  | "CASH_HANDOVER_SUBMITTED"
  | "DIGITAL_METAL_PURCHASE"
  | "DIGITAL_METAL_SELL"
  | "WALLET_REDEMPTION_REQUESTED"
  | "DIGITAL_METAL_REDEMPTION_CHARGE_PAID"
  | "GOLD_LEASE_STARTED"
  | "AIRA_SELL_QUOTE";

/** One alert in the admin bell. */
export type StaffNotification = {
  id: string;
  type: StaffNotificationType;
  title: string;
  body: string | null;
  /** Admin path to open. */
  link: string | null;
  branchId: string | null;
  createdAt: string;
  read: boolean;
};

export type StaffNotificationsPage = { items: StaffNotification[]; unread: number; nextCursor: string | null };
