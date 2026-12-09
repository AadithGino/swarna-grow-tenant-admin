/** Demo data for online payment and OTP usage reports (mock mode only). */
import type {
  StaffNotification,
  TenantBrandingTheme,
  OnlinePaymentsSummary,
  OtpEventRow,
  OtpUsage,
  PlatformOnlinePayments,
  PlatformOtpUsage,
} from "@/src/types/usage-reports";

const rate = (success: number, failed: number) =>
  success + failed ? Math.round((success / (success + failed)) * 1000) / 10 : null;

function counts(attempts: number, success: number, failed: number, collectedPaise: number) {
  return { attempts, success, failed, pending: attempts - success - failed, collectedPaise, successRate: rate(success, failed) };
}

function days(n: number, end = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(end.getTime() - (n - 1 - i) * 86_400_000 + 5.5 * 3_600_000);
    return d.toISOString().slice(0, 10);
  });
}

export function mockOnlinePaymentsSummary(): OnlinePaymentsSummary {
  const list = days(30);
  const daily = list.map((day, i) => {
    const attempts = 18 + ((i * 7) % 11);
    const failed = 2 + (i % 4);
    const success = attempts - failed - (i === list.length - 1 ? 1 : 0);
    return { day, ...counts(attempts, success, failed, success * 420_000) };
  });
  const sum = daily.reduce((a, r) => ({ attempts: a.attempts + r.attempts, success: a.success + r.success, failed: a.failed + r.failed, collectedPaise: a.collectedPaise + r.collectedPaise }), { attempts: 0, success: 0, failed: 0, collectedPaise: 0 });
  return {
    range: { from: list[0], to: list[list.length - 1] },
    totals: counts(sum.attempts, sum.success, sum.failed, sum.collectedPaise),
    bySource: [
      { source: "APP", label: "Scheme payments in the app", ...counts(Math.round(sum.attempts * 0.7), Math.round(sum.success * 0.72), Math.round(sum.failed * 0.6), Math.round(sum.collectedPaise * 0.62)) },
      { source: "LINK", label: "Payment links", ...counts(Math.round(sum.attempts * 0.12), Math.round(sum.success * 0.12), Math.round(sum.failed * 0.1), Math.round(sum.collectedPaise * 0.1)) },
      { source: "STORE", label: "Online store", ...counts(Math.round(sum.attempts * 0.18), Math.round(sum.success * 0.16), Math.round(sum.failed * 0.3), Math.round(sum.collectedPaise * 0.28)) },
    ],
    byAccount: [
      { accountKey: "MAIN", label: "Main account", ...counts(Math.round(sum.attempts * 0.64), Math.round(sum.success * 0.65), Math.round(sum.failed * 0.6), Math.round(sum.collectedPaise * 0.66)) },
      { accountKey: "branch:brn_02:acc_kot", label: "Kothamangalam account", ...counts(Math.round(sum.attempts * 0.36), Math.round(sum.success * 0.35), Math.round(sum.failed * 0.4), Math.round(sum.collectedPaise * 0.34)) },
    ],
    daily,
    failureReasons: [
      { code: "CUSTOMER_CANCELLED", label: "Customer cancelled the payment", count: 41 },
      { code: "EXPIRED", label: "Not completed in time (expired)", count: 23 },
      { code: "PAYMENT_DECLINED", label: "Declined by the customer's bank", count: 14 },
      { code: "INSUFFICIENT_FUNDS", label: "Insufficient balance", count: 6 },
    ],
    stuckPending: { count: 1, olderThanMinutes: 30 },
    webhooks: { signatureFailed: 0, failed: 0 },
    alerts: [],
  };
}

function otpCounts(requested: number, sent: number, verified: number, blocked = 0, failed = 0) {
  const reused = Math.max(0, requested - sent - blocked - failed);
  return { requested, sent, reused, failed, blocked, verified, wrongAttempts: Math.round(sent * 0.08), verifiedRate: sent + reused ? Math.round((verified / (sent + reused)) * 1000) / 10 : null };
}

export function mockOtpUsage(): OtpUsage {
  const list = days(30);
  const daily = list.map((day, i) => {
    const sent = 22 + ((i * 5) % 13);
    return { day, ...otpCounts(sent + 3, sent, Math.round(sent * 0.86), 2, 1) };
  });
  const t = daily.reduce((a, r) => ({ requested: a.requested + r.requested, sent: a.sent + r.sent, verified: a.verified + r.verified, blocked: a.blocked + r.blocked, failed: a.failed + r.failed }), { requested: 0, sent: 0, verified: 0, blocked: 0, failed: 0 });
  return {
    range: { from: list[0], to: list[list.length - 1] },
    totals: otpCounts(t.requested, t.sent, t.verified, t.blocked, t.failed),
    byPurpose: [
      { purpose: "LOGIN", label: "Customer login", ...otpCounts(Math.round(t.requested * 0.78), Math.round(t.sent * 0.78), Math.round(t.verified * 0.8)) },
      { purpose: "SIGNUP", label: "Customer sign-up", ...otpCounts(Math.round(t.requested * 0.17), Math.round(t.sent * 0.17), Math.round(t.verified * 0.16)) },
      { purpose: "PASSWORD_RESET", label: "Password reset", ...otpCounts(Math.round(t.requested * 0.05), Math.round(t.sent * 0.05), Math.round(t.verified * 0.04)) },
    ],
    byPayer: [{ payer: "TENANT", ...otpCounts(t.requested, t.sent, t.verified, t.blocked, t.failed) }],
    daily,
    smsAccount: "OWN",
    alerts: [],
  };
}

export function mockOtpEvents(mobile?: string): { items: OtpEventRow[]; nextCursor: string | null } {
  const statuses: OtpEventRow["status"][] = ["VERIFIED", "VERIFIED", "NOT_USED", "VERIFIED", "COOLDOWN", "TOO_MANY_WRONG", "VERIFIED", "WAITING"];
  const items = statuses.map((status, i) => ({
    id: `otpe_mock_${i}`,
    at: new Date(Date.now() - i * 41 * 60_000).toISOString(),
    mobile: `+91 98${i}XX XX${(40 + i * 7) % 100}`,
    purpose: i % 5 === 3 ? "PASSWORD_RESET" : i % 4 === 2 ? "SIGNUP" : "LOGIN",
    purposeLabel: i % 5 === 3 ? "Password reset" : i % 4 === 2 ? "Customer sign-up" : "Customer login",
    payer: "TENANT" as const,
    outcome: status === "COOLDOWN" ? "COOLDOWN" : "SENT",
    status,
    wrongAttempts: status === "TOO_MANY_WRONG" ? 5 : status === "VERIFIED" && i === 3 ? 1 : 0,
    verifiedAt: status === "VERIFIED" ? new Date(Date.now() - i * 41 * 60_000 + 40_000).toISOString() : null,
  }));
  return { items: mobile ? items.slice(0, 2) : items, nextCursor: null };
}

export function mockPlatformOnlinePayments(): PlatformOnlinePayments {
  const base = mockOnlinePaymentsSummary();
  const tenants = [
    { tenantId: "tnt_01", name: "Malabar Gold Retail", tenantCode: "MGR", ...counts(2140, 1820, 260, 76_000_00_00), webhooks: { signatureFailed: 0, failed: 0 }, alerts: [] },
    { tenantId: "tnt_02", name: "Ponnu Jewellers", tenantCode: "PONNU", ...counts(610, 290, 300, 12_500_00_00), webhooks: { signatureFailed: 7, failed: 0 },
      alerts: [
        { code: "LOW_SUCCESS_RATE", message: "Only 49.2% of online payments succeeded in this period." },
        { code: "WEBHOOK_LOGIN_FAILING", message: "7 PhonePe webhooks failed login in the last 24 hours. The webhook username or password may be wrong." },
      ] },
    { tenantId: "tnt_03", name: "Sree Lakshmi Gold", tenantCode: "SLG", ...counts(380, 341, 31, 9_800_00_00), webhooks: { signatureFailed: 0, failed: 0 }, alerts: [] },
  ];
  return {
    range: base.range,
    totals: counts(3130, 2451, 591, 98_300_00_00),
    daily: base.daily,
    tenants,
    alerts: tenants.flatMap((t) => t.alerts.map((a) => ({ ...a, tenantId: t.tenantId, name: t.name }))),
  };
}

export function mockPlatformOtpUsage(): PlatformOtpUsage {
  const base = mockOtpUsage();
  const tenants = [
    { tenantId: "tnt_01", name: "Malabar Gold Retail", tenantCode: "MGR", ...otpCounts(1420, 1380, 1210), sentOnPlatformAccount: 0, sentOnOwnAccount: 1380, alerts: [] },
    { tenantId: "tnt_02", name: "Ponnu Jewellers", tenantCode: "PONNU", ...otpCounts(940, 910, 302, 20), sentOnPlatformAccount: 910, sentOnOwnAccount: 0,
      alerts: [
        { code: "OTP_SPIKE", message: "212 OTP requests today, against about 31 a day normally." },
        { code: "OTP_LOW_VERIFY", message: "Only 33.2% of OTPs sent in the last 7 days were entered. This can mean bots are requesting codes." },
      ] },
    { tenantId: "tnt_03", name: "Sree Lakshmi Gold", tenantCode: "SLG", ...otpCounts(310, 301, 270), sentOnPlatformAccount: 301, sentOnOwnAccount: 0, alerts: [] },
    { tenantId: null, name: "Jeweller sign-up (no shop yet)", tenantCode: null, ...otpCounts(18, 18, 15), sentOnPlatformAccount: 18, sentOnOwnAccount: 0, alerts: [] },
  ];
  return {
    ...base,
    totals: otpCounts(2688, 2609, 1797, 20),
    byPayer: [
      { payer: "TENANT", ...otpCounts(1420, 1380, 1210) },
      { payer: "PLATFORM", ...otpCounts(1268, 1229, 587, 20) },
    ],
    estimatedPlatformCostPaise: 1229 * 18,
    costPerSmsPaise: 18,
    tenants,
    alerts: tenants.flatMap((t) => t.alerts.map((a) => ({ ...a, tenantId: t.tenantId, name: t.name }))),
  };
}

/**
 * Mock mode: custom branding is off unless the page was opened with `?mockBranding=1` once in the
 * tab (remembered for the session), so both looks can be previewed.
 */
export function mockBrandingTheme(): TenantBrandingTheme {
  let on = false;
  try {
    const param = new URLSearchParams(window.location.search).get("mockBranding");
    if (param === "1") sessionStorage.setItem("sg-mock-branding", "1");
    if (param === "0") sessionStorage.removeItem("sg-mock-branding");
    on = sessionStorage.getItem("sg-mock-branding") === "1";
  } catch {
    on = false;
  }
  if (!on) return { enabled: false };
  return {
    enabled: true,
    displayName: "Ponnu Jewellers",
    logoUrl: null,
    primaryColor: "#1f4e79",
    accentColor: "#e0a526",
    revision: 3,
  };
}

const mockNotificationRead = new Set<string>();

/** Demo alerts for the admin bell (mock mode). */
export function mockStaffNotifications(): { items: StaffNotification[]; unread: number; nextCursor: null } {
  const now = Date.now();
  const rows: Array<Omit<StaffNotification, "read">> = [
    { id: "snt_1", type: "SUPPORT_TICKET_NEW", title: "New support ticket from Anjali Nair", body: "SG-1049 · Payment updated but receipt missing", link: "/support?ticket=grv_01", branchId: null, createdAt: new Date(now - 4 * 60_000).toISOString() },
    { id: "snt_2", type: "ONLINE_PAYMENT_RECEIVED", title: "₹5,000 received online from Ramesh S", body: "Receipt RCP-2609-0184", link: "/collections", branchId: null, createdAt: new Date(now - 26 * 60_000).toISOString() },
    { id: "snt_3", type: "KYC_SUBMITTED", title: "Muhammed G submitted KYC", body: "Check the documents and verify", link: "/customers/cus_04", branchId: null, createdAt: new Date(now - 95 * 60_000).toISOString() },
    { id: "snt_4", type: "CASH_HANDOVER_SUBMITTED", title: "Anu TP handed over ₹32,500", body: "Waiting for you to accept", link: "/cash-control", branchId: null, createdAt: new Date(now - 3 * 3_600_000).toISOString() },
    { id: "snt_5", type: "REDEMPTION_REQUESTED", title: "Priya Pillai requested a redemption", body: "Review and approve in Maturity & redemption", link: "/maturity?view=queue", branchId: null, createdAt: new Date(now - 26 * 3_600_000).toISOString() },
    { id: "snt_6", type: "STORE_ORDER_PAID", title: "New store order SO-1042 paid · ₹1,24,500", body: "From Sreedevi B", link: "/ecommerce/orders", branchId: null, createdAt: new Date(now - 30 * 3_600_000).toISOString() },
  ];
  const items = rows.map((row, i) => ({ ...row, read: i >= 3 || mockNotificationRead.has(row.id) }));
  return { items, unread: items.filter((row) => !row.read).length, nextCursor: null };
}

export function mockMarkNotificationRead(id?: string) {
  if (id) mockNotificationRead.add(id);
  else for (const row of mockStaffNotifications().items) mockNotificationRead.add(row.id);
}
