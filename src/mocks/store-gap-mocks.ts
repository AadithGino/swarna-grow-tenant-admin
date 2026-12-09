/**
 * Demo data for store screens that had no mock handler: advance bookings, booking policies,
 * push campaigns, courier COD orders, store payment exceptions and the shared
 * "Payments needing attention" queue. Shapes follow the backend views
 * (bookingView / policyVersionView / listCourierCodOrders / payments-needing-attention).
 */
import { demoProducts } from "./commerce-demo-mocks";

const NOW = new Date("2026-10-25T10:30:00+05:30").getTime();
const at = (days: number, hours = 0) => new Date(NOW + days * 86_400_000 + hours * 3_600_000).toISOString();
const contract = (payload: unknown, meta?: unknown) => ({ __contract: true, payload, ...(meta ? { meta } : {}) });

const customers = [
  { id: "cus_10482", name: "Anjali Nair", mobile: "+91 98470 12345", customerNumber: "CUS-10482" },
  { id: "cus_10484", name: "Priya Pillai", mobile: "+91 94460 34567", customerNumber: "CUS-10484" },
  { id: "cus_10487", name: "Fathima Rahman", mobile: "+91 98460 78901", customerNumber: "CUS-10487" },
  { id: "cus_10488", name: "Joseph Mathew", mobile: "+91 97459 88123", customerNumber: "CUS-10488" },
  { id: "cus_10489", name: "Lakshmi Menon", mobile: "+91 96330 90234", customerNumber: "CUS-10489" },
];
const branch = { id: "br_koc", name: "Kochi Showroom", code: "KOC" };

const policySnapshot = {
  policyVersionId: "ebpv_wedding_2",
  termsText: "Advance holds the design and today's gold rate for 72 hours. Balance is due within 7 days of the shop confirming the final weight. Cancelling keeps 2% of the advance.",
  termsAcceptedAt: at(-6),
  cancellationFeeBps: 200,
  lapseFeeBps: 100,
  allowWeightAdjustment: true,
  weightToleranceBps: 300,
  rateRule: "LOWER_OF_BOOKED_AND_BILLING_DAY",
};

type BookingSeed = {
  n: number;
  status: string;
  cust: number;
  product: number;
  estimate: number;
  advanceRequired: number;
  advanceCaptured: number;
  days: number;
  billed?: { total: number; subtotal: number; tax: number };
  balanceCaptured?: number;
  cancelled?: boolean;
  expired?: boolean;
};

const seeds: BookingSeed[] = [
  { n: 1031, status: "PENDING_ADVANCE", cust: 3, product: 0, estimate: 27_176_600, advanceRequired: 2_717_660, advanceCaptured: 0, days: 0 },
  { n: 1030, status: "CONFIRMED", cust: 0, product: 2, estimate: 19_130_800, advanceRequired: 1_913_080, advanceCaptured: 1_913_080, days: -2 },
  { n: 1029, status: "CONFIRMED", cust: 4, product: 1, estimate: 5_577_500, advanceRequired: 557_750, advanceCaptured: 557_750, days: -3 },
  {
    n: 1028, status: "BALANCE_PENDING", cust: 1, product: 0, estimate: 27_176_600, advanceRequired: 2_717_660, advanceCaptured: 2_717_660, days: -6,
    billed: { total: 27_420_900, subtotal: 26_622_233, tax: 798_667 },
  },
  {
    n: 1027, status: "CONVERTED", cust: 2, product: 3, estimate: 7_444_300, advanceRequired: 744_430, advanceCaptured: 744_430, days: -12,
    billed: { total: 7_398_100, subtotal: 7_182_621, tax: 215_479 }, balanceCaptured: 6_653_670,
  },
  { n: 1026, status: "CANCELLED", cust: 3, product: 2, estimate: 19_130_800, advanceRequired: 1_913_080, advanceCaptured: 1_913_080, days: -15, cancelled: true },
  { n: 1025, status: "EXPIRED", cust: 4, product: 1, estimate: 5_577_500, advanceRequired: 557_750, advanceCaptured: 557_750, days: -24, expired: true },
];

function bookingRow(s: BookingSeed) {
  const p = demoProducts[s.product] ?? demoProducts[0];
  const c = customers[s.cust];
  const billing = s.billed
    ? {
        totalPaise: s.billed.total,
        subtotalPaise: s.billed.subtotal,
        taxPaise: s.billed.tax,
        balancePaise: s.billed.total - s.advanceCaptured,
        excessAdvancePaise: 0,
        rateSource: "BOOKED_RATE",
        adjustments: [],
      }
    : null;
  const cancellationFee = s.cancelled ? Math.floor((s.advanceCaptured * 200 + 5_000) / 10_000) : null;
  const lapseFee = s.expired ? Math.floor((s.advanceCaptured * 100 + 5_000) / 10_000) : null;
  return {
    id: `ebk_${s.n}`,
    bookingNumber: `BK-${s.n}`,
    status: s.status,
    paymentStatus: s.balanceCaptured ? "FULLY_PAID" : s.advanceCaptured ? "ADVANCE_PAID" : "UNPAID",
    refundStatus: s.cancelled || s.expired ? "SETTLED" : "NONE",
    product: { id: p.id, name: p.name, sku: p.sku },
    pickupBranchId: branch.id,
    pickupBranch: branch,
    estimateTotalPaise: s.estimate,
    advance: { requiredPaise: s.advanceRequired, capturedPaise: s.advanceCaptured, capturedAt: s.advanceCaptured ? at(s.days, 1) : null },
    balance: { requiredPaise: billing?.balancePaise ?? null, capturedPaise: s.balanceCaptured ?? 0 },
    finalBilling: billing,
    rateProtectedUntil: at(s.days + 3),
    advanceDueAt: s.status === "PENDING_ADVANCE" ? at(0, 0.5) : at(s.days, 0.5),
    balanceDueAt: billing ? at(s.days + 7) : null,
    expiryAt: at(s.days + 14),
    policy: policySnapshot,
    pricesFrozen: true,
    bookedGoldWeightMg: 32_450,
    convertedOrderId: s.status === "CONVERTED" ? "eord_1046" : null,
    order: s.status === "CONVERTED" ? { id: "eord_1046", orderNumber: "SO-1046", status: "PAID", totalPaise: s.billed?.total ?? 0 } : null,
    cancelledAt: s.cancelled ? at(s.days + 2) : null,
    cancellationFeePaise: cancellationFee,
    expiredAt: s.expired ? at(s.days + 14) : null,
    lapseFeePaise: lapseFee,
    refunds:
      s.cancelled || s.expired
        ? [{
            id: `erf_${s.n}`,
            status: "SETTLED",
            amountPaise: s.advanceCaptured - (cancellationFee ?? lapseFee ?? 0),
            source: "GATEWAY",
            reason: s.cancelled ? "Booking cancelled" : "Booking lapsed",
            at: at(s.days + 3),
          }]
        : [],
    createdAt: at(s.days),
    customerId: c.id,
    customer: c,
    cancelReason: s.cancelled ? "Customer chose a different design" : null,
    cancelledBy: s.cancelled ? "usr_owner" : null,
    feeWaiver: null,
    lastPaymentFailure: null,
    expiryDeferrals: 0,
    billingRevisions: [],
    version: 3,
  };
}

const bookings = seeds.map(bookingRow);

const policyVersions = [
  {
    id: "ebpv_wedding_2", policyKey: "wedding-orders", version: 2, name: "Wedding orders", status: "PUBLISHED",
    advance: { mode: "PERCENT", percentBps: 1_000, minPaise: 500_000 }, rateRule: "LOWER_OF_BOOKED_AND_BILLING_DAY",
    rateProtectionHours: 72, rateProtectionEndsBeforeBalanceDeadline: true, advanceWindowMinutes: 30, balanceWindowHours: 168,
    eligiblePickupBranchIds: [branch.id], cancellationFeeBps: 200, lapseFeeBps: 100, allowWeightAdjustment: true,
    weightToleranceBps: 300, reminderHoursBeforeDue: [48, 6], termsText: policySnapshot.termsText, publishedAt: at(-30),
  },
  {
    id: "ebpv_wedding_1", policyKey: "wedding-orders", version: 1, name: "Wedding orders", status: "RETIRED",
    advance: { mode: "PERCENT", percentBps: 1_500, minPaise: 0 }, rateRule: "BOOKED_RATE",
    rateProtectionHours: 48, rateProtectionEndsBeforeBalanceDeadline: true, advanceWindowMinutes: 30, balanceWindowHours: 120,
    eligiblePickupBranchIds: [], cancellationFeeBps: 0, lapseFeeBps: null, allowWeightAdjustment: false,
    weightToleranceBps: 0, reminderHoursBeforeDue: [24], termsText: "Advance holds the design for 48 hours.", publishedAt: at(-90),
  },
  {
    id: "ebpv_coins_1", policyKey: "coins", version: 1, name: "Coins and bars", status: "DRAFT",
    advance: { mode: "FIXED", fixedPaise: 200_000, minPaise: 0 }, rateRule: "BILLING_DAY",
    rateProtectionHours: 24, rateProtectionEndsBeforeBalanceDeadline: true, advanceWindowMinutes: 15, balanceWindowHours: 48,
    eligiblePickupBranchIds: [], cancellationFeeBps: 0, lapseFeeBps: null, allowWeightAdjustment: false,
    weightToleranceBps: 0, reminderHoursBeforeDue: [12], termsText: "Coins are billed at the day's rate.", publishedAt: null,
  },
];

const policyAssignments = [
  { id: "ebpa_1", scopeType: "CATEGORY", scopeId: "ecat_necklaces", bookingEnabled: true, policyVersionId: "ebpv_wedding_2", scopeName: "Necklaces" },
  { id: "ebpa_2", scopeType: "CATEGORY", scopeId: "ecat_bangles", bookingEnabled: true, policyVersionId: "ebpv_wedding_2", scopeName: "Bangles" },
];

const campaigns = [
  { id: "epc_3", kind: "PRODUCT", status: "COMPLETED", title: "Lakshmi temple necklace is back in stock", productId: demoProducts[0]?.id ?? null, categoryId: null,
    stats: { eligibleCustomers: 412, messagesQueued: 412, delivered: 398, failed: 6, pending: 8 }, skippedReason: null, createdAt: at(-1, -3) },
  { id: "epc_2", kind: "CATEGORY", status: "SENDING", title: "New bangles for the wedding season", productId: null, categoryId: "ecat_bangles",
    stats: { eligibleCustomers: 655, messagesQueued: 655, delivered: 310, failed: 2, pending: 343 }, skippedReason: null, createdAt: at(0, -2) },
  { id: "epc_1", kind: "PRODUCT", status: "SKIPPED", title: "Emerald drop jhumkas price drop", productId: demoProducts[3]?.id ?? null, categoryId: null,
    stats: { eligibleCustomers: 0, messagesQueued: 0, delivered: 0, failed: 0, pending: 0 }, skippedReason: "No customers have opted in to offers", createdAt: at(-4) },
];

const codOrders: Record<string, unknown[]> = {
  awaiting_collection: [
    { orderId: "eord_1042", orderNumber: "SO-1042", status: "SHIPPED", totalPaise: 1_204_000, expectedCodPaise: 1_204_000, version: 4, updatedAt: at(-1),
      courierCod: { providerId: "MANUAL", trackingReference: "DTDC-77812043", expectedAmountPaise: 1_204_000, collectionStatus: "AWAITING_COLLECTION", remittanceStatus: "NOT_APPLICABLE" } },
    { orderId: "eord_1039", orderNumber: "SO-1039", status: "SHIPPED", totalPaise: 4_841_500, expectedCodPaise: 4_841_500, version: 4, updatedAt: at(-2),
      courierCod: { providerId: "MANUAL", trackingReference: "BLUEDART-90311", expectedAmountPaise: 4_841_500, collectionStatus: "AWAITING_COLLECTION", remittanceStatus: "NOT_APPLICABLE" } },
  ],
  awaiting_remittance: [
    { orderId: "eord_1036", orderNumber: "SO-1036", status: "DELIVERED", totalPaise: 2_390_000, expectedCodPaise: 2_390_000, version: 6, updatedAt: at(-3),
      courierCod: { providerId: "MANUAL", trackingReference: "DTDC-77790122", expectedAmountPaise: 2_390_000, collectionStatus: "CONFIRMED", collectionConfirmedAt: at(-3), remittanceStatus: "OWED" } },
    { orderId: "eord_1033", orderNumber: "SO-1033", status: "DELIVERED", totalPaise: 860_000, expectedCodPaise: 860_000, version: 6, updatedAt: at(-4),
      courierCod: { providerId: "MANUAL", trackingReference: "DTDC-77788410", expectedAmountPaise: 860_000, collectionStatus: "CONFIRMED", collectionConfirmedAt: at(-4), remittanceStatus: "OWED" } },
    { orderId: "eord_1030", orderNumber: "SO-1030", status: "DELIVERED", totalPaise: 1_515_000, expectedCodPaise: 1_515_000, version: 6, updatedAt: at(-5),
      courierCod: { providerId: "MANUAL", trackingReference: "BLUEDART-90244", expectedAmountPaise: 1_515_000, collectionStatus: "CONFIRMED", collectionConfirmedAt: at(-5), remittanceStatus: "OWED" } },
  ],
};

const attentionItems = [
  {
    id: "ecom:LATE_SUCCESS:epa_7781", domain: "ECOMMERCE", kind: "LATE_SUCCESS", reasonLabel: "Late success",
    nextActionLabel: "Refund or keep the order", amountPaise: 2_377_015, currency: "INR", status: "OPEN",
    customer: { id: "cus_10488", name: "Joseph Mathew", mobile: "+91 97459 88123", customerNumber: "CUS-10488" },
    transactionLabel: "Order SO-1046", transactionHref: "/ecommerce/orders/eord_1046", refundObligation: null, updatedAt: at(0, -1),
  },
  {
    id: "ecom:AMOUNT_MISMATCH:epa_7764", domain: "ECOMMERCE", kind: "AMOUNT_MISMATCH", reasonLabel: "Amount mismatch",
    nextActionLabel: "Check the gateway amount", amountPaise: 16_613_398, currency: "INR", status: "OPEN",
    customer: { id: "cus_10484", name: "Priya Pillai", mobile: "+91 94460 34567", customerNumber: "CUS-10484" },
    transactionLabel: "Order SO-1044", transactionHref: "/ecommerce/orders/eord_1044", refundObligation: null, updatedAt: at(-1),
  },
  {
    id: "dm:DUPLICATE_PAYMENT:dmbo_7166", domain: "DIGITAL_METALS", kind: "DUPLICATE_PAYMENT", reasonLabel: "Duplicate payment",
    nextActionLabel: "Refund the duplicate", amountPaise: 624_576, currency: "INR", status: "REFUND_PENDING",
    customer: { id: "cus_10486", name: "Sreedevi B", mobile: "+91 96568 56789", customerNumber: "CUS-10486" },
    transactionLabel: "Digital gold buy dmbo_7166", transactionHref: "/digital-metals/purchases/dmbo_7166",
    refundObligation: { domain: "DIGITAL_METALS", refundCaseId: "dmrf_201", status: "PENDING", amountPaise: 624_576 }, updatedAt: at(-2),
  },
];

export function storeGapMock(mockKey: string, params: Record<string, unknown>, url?: string): unknown | undefined {
  switch (mockKey) {
    case "goldRateNotifications": {
      const rows = [
        { id: "grn_3", title: "Gold rate today: ₹7,200/g", ratePerGramPaise: 720000, schemeEffectiveDate: "2026-09-14", status: "SENT", stats: { delivered: 812, failed: 6 } },
        { id: "grn_2", title: "Gold rate today: ₹7,188/g", ratePerGramPaise: 718800, schemeEffectiveDate: "2026-09-13", status: "SENT", stats: { delivered: 798, failed: 3 } },
        { id: "grn_1", title: "Gold rate today: ₹7,214/g", ratePerGramPaise: 721400, schemeEffectiveDate: "2026-09-11", status: "SENT", stats: { delivered: 790, failed: 0 } },
      ];
      return contract(rows, { nextCursor: null, hasMore: false, limit: 10 });
    }
    case "ecommerceBookings": {
      const status = params.status ? String(params.status) : "";
      const q = String(params.q ?? "").trim().toLowerCase();
      let rows = bookings;
      if (status) rows = rows.filter((b) => b.status === status);
      if (q) rows = rows.filter((b) => `${b.bookingNumber} ${b.customer.name} ${b.product.name}`.toLowerCase().includes(q));
      return contract(rows, { nextCursor: null, hasMore: false, limit: 20 });
    }
    case "ecommerceBooking": {
      const id = String(params.bookingId ?? decodeURIComponent(String(url ?? "").split("?")[0].split("/").pop() ?? ""));
      const row = bookings.find((b) => b.id === id) ?? bookings[1];
      return contract({
        ...row,
        attempts: row.advance.capturedPaise
          ? [{ id: `epa_${row.bookingNumber}`, purpose: "BOOKING_ADVANCE", status: "SUCCEEDED", amountPaise: row.advance.capturedPaise,
               providerOrderId: "order_demo", operationalStatus: null, failureReason: null, expiresAt: null, createdAt: row.createdAt }]
          : [],
        events: [],
      });
    }
    case "ecommerceBookingPolicies":
      return contract({ versions: policyVersions });
    case "ecommerceBookingPolicyAssignments":
      return contract({ assignments: policyAssignments });
    case "getEcommercePromotionCampaigns":
      return contract({ items: campaigns, meta: { nextCursor: null, hasMore: false } });
    case "listCourierCodOrders":
      return contract(codOrders[String(params.queue ?? "")] ?? [], { nextCursor: null, hasMore: false });
    case "ecommercePaymentExceptions":
      return contract({ items: attentionItems.filter((i) => i.domain === "ECOMMERCE") });
    case "paymentsNeedingAttention":
      return contract({ computedAt: at(0), items: attentionItems, domainsIncluded: { ecommerce: true, digitalMetals: true } });
    default:
      return undefined;
  }
}
