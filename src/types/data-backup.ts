export type DataBackupFrequency = "DAILY" | "WEEKLY" | "MONTHLY";
export type DataBackupRunStatus = "QUEUED" | "BUILDING" | "READY" | "SENT" | "FAILED";
/** How long the file is kept: daily 7 days, weekly 35, monthly 365, "send now" 30. */
export type DataBackupRetentionTier = "DAILY" | "WEEKLY" | "MONTHLY" | "MANUAL";

export type DataBackupSettings = {
  enabled: boolean;
  recipients: string[];
  frequency: DataBackupFrequency;
  updatedAt: string | null;
  updatedBy: string | null;
};

export type DataBackupRun = {
  id: string;
  trigger: "SCHEDULE" | "MANUAL";
  frequency: DataBackupFrequency | null;
  businessDate: string;
  status: DataBackupRunStatus;
  recipients: string[];
  fileName: string | null;
  sizeBytes: number;
  rowCounts: Record<string, number> | null;
  downloadable: boolean;
  retentionTier: DataBackupRetentionTier | null;
  /** When the file will be deleted; null until it is stored. */
  keptUntil: string | null;
  /** Set once the nightly cleanup has deleted the file. */
  removedAt: string | null;
  linkActive: boolean;
  linkRevokedAt: string | null;
  downloadCount: number;
  lastDownloadedAt: string | null;
  recentDownloads: Array<{ at: string; ip?: string; userAgent?: string }>;
  createdAt: string;
  sentAt: string | null;
  errorMessage: string | null;
};

export type DataBackupOverview = {
  settings: DataBackupSettings;
  emailReady: boolean;
  schedule: string;
  runs: DataBackupRun[];
};

/** What the public download page shows. */
export type PublicBackupDetails = {
  shopName: string | null;
  kind: DataBackupFrequency | "ON_DEMAND";
  businessDate: string;
  dataAsOf: string;
  fileName: string;
  sizeBytes: number;
  rowCounts: Record<string, number>;
  keptUntil?: string | null;
};
