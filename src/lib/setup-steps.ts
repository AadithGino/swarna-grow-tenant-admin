/**
 * First-time setup steps for the online store and digital gold. UI only:
 * each step is worked out from data the panel already loads (checkout
 * readiness blockers, settings, rates, products, capability).
 */

export type SetupStep = {
  key: string;
  title: string;
  detail: string;
  done: boolean;
  href?: string;
  action?: string;
  /** Done by Swarna Grow, not the shop: no button, just a status. */
  external?: boolean;
};

type Blocker = { code?: string | null };

const BUSINESS_CODES = new Set(["MISSING_SELLER_LEGAL_NAME", "MISSING_OR_INVALID_SELLER_GSTIN", "MISSING_REGISTERED_STATE"]);
const TAX_CODES = new Set([
  "MISSING_CATALOG_DEFAULT_CLASSIFICATION",
  "MISSING_ACTIVE_TAX_RATES",
  "TAX_PRESENTATION_UNCONFIGURED",
  "CHECKOUT_BLOCKED_ESTIMATE_ONLY",
  "MISSING_DEFAULT_ITEM_CLASSIFICATION",
  "UNKNOWN_ITEM_CLASSIFICATION",
  "MISSING_ACCOUNTANT_SIGN_OFF",
  "MISSING_ACCOUNTANT_APPROVED_AT",
  "MISSING_HSN_SAC_MAPPING",
  "MISSING_COMPONENT_TAX_LINES",
  "INVALID_COMPONENT_LINE",
  "INVALID_COMPONENT_RATE",
]);
const DELIVERY_CODES = new Set(["MISSING_DEFAULT_PLACE_OF_SUPPLY", "MISSING_SUPPORTED_DESTINATIONS"]);
const POLICY_CODES = new Set(["STORE_POLICIES_NOT_PUBLISHED"]);

function has(blockers: Blocker[], codes: Set<string>) {
  return blockers.some((b) => b.code && codes.has(b.code));
}

export function storeSetupSteps(input: {
  blockers: Blocker[];
  checkoutTaxConfig?: Record<string, unknown> | null;
  checkoutTaxReady?: boolean;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  policiesApproved: number;
  policiesTotal?: number;
  storeRateSet: boolean;
  publishedProducts: number;
}): SetupStep[] {
  const cfg = input.checkoutTaxConfig ?? {};
  const businessDone = !has(input.blockers, BUSINESS_CODES) && Boolean(cfg.sellerLegalName) && Boolean(cfg.sellerGstin);
  const taxDone =
    !has(input.blockers, TAX_CODES) && (input.checkoutTaxReady === true || cfg.presentation === "ACCOUNTANT_COMPONENT_APPROVED");
  const handover = input.pickupEnabled || input.deliveryEnabled;
  const deliveryDone = handover && !has(input.blockers, DELIVERY_CODES);
  const total = input.policiesTotal ?? 4;
  const policiesDone = input.policiesApproved >= total && !has(input.blockers, POLICY_CODES);
  return [
    {
      key: "business",
      title: "Business details",
      detail: businessDone ? "Legal name and GSTIN are set" : "Your legal name and GSTIN, printed on every invoice",
      done: businessDone,
      href: "/settings/business-gst",
      action: "Add business details",
    },
    {
      key: "tax",
      title: "GST",
      detail: taxDone ? "GST is worked out on every bill" : "Pick the standard 3% setup. Rates and HSN codes fill in for you",
      done: taxDone,
      href: "/settings/business-gst",
      action: "Set up GST",
    },
    {
      key: "delivery",
      title: "Delivery & pickup",
      detail: deliveryDone
        ? [input.pickupEnabled ? "Branch pickup" : null, input.deliveryEnabled ? "Delivery" : null].filter(Boolean).join(" and ") + " on"
        : "Choose pickup branches, or delivery areas and the charge",
      done: deliveryDone,
      href: "/ecommerce/fulfilment",
      action: "Set up delivery",
    },
    {
      key: "policies",
      title: "Store policies",
      detail: policiesDone ? "Shipping, returns, cancellation and refunds approved" : `${Math.min(input.policiesApproved, total)} of ${total} policies approved`,
      done: policiesDone,
      href: "/ecommerce/fulfilment?tab=policies",
      action: "Write policies",
    },
    {
      key: "rate",
      title: "Today's store rate",
      detail: input.storeRateSet ? "Products are priced from it" : "Products can't be priced without it",
      done: input.storeRateSet,
      href: "/ecommerce/gold-rates?publish=1",
      action: "Publish a rate",
    },
    {
      key: "product",
      title: "First product",
      detail: input.publishedProducts ? `${input.publishedProducts} live in the shop` : "Add a product with a photo and publish it",
      done: input.publishedProducts > 0,
      href: "/ecommerce/products/new",
      action: "Add a product",
    },
  ];
}

type DmAsset = { metal?: string; finenessPpm?: number; rateTiming?: string; issues?: { code?: string }[] };

export function digitalGoldSetupSteps(input: {
  tenantEnabled: boolean;
  assets: DmAsset[];
  taxProfileApproved: boolean;
  termsVersion: string | number | null | undefined;
}): SetupStep[] {
  const assets = input.assets;
  const settingsDone = assets.length > 0 && assets.every((a) => !(a.issues ?? []).some((i) => /SETTINGS/.test(String(i.code))));
  const ratesDone =
    assets.length > 0 &&
    assets.every(
      (a) => !["MISSING", "STALE"].includes(String(a.rateTiming ?? "")) && !(a.issues ?? []).some((i) => /RATE/.test(String(i.code))),
    );
  const approvalDone = input.taxProfileApproved && input.termsVersion != null && input.termsVersion !== "";
  return [
    {
      key: "enable",
      title: "Switch on",
      detail: input.tenantEnabled ? "Digital gold is switched on" : "Turn on Digital Gold & Silver in Settings → Operations",
      done: input.tenantEnabled,
      href: "/settings/operations",
      action: "Switch on",
    },
    {
      key: "fees",
      title: "Fees & tax",
      detail: settingsDone ? "Fees and GST set for each metal" : "Set buy and sell fees, and use the standard 3% GST",
      done: settingsDone,
      href: "/digital-metals/settings",
      action: "Set fees & tax",
    },
    {
      key: "rates",
      title: "Today's rates",
      detail: ratesDone ? "Buy and sell rates are live" : "Publish what customers buy and sell at",
      done: ratesDone,
      href: "/digital-metals/rates#publish",
      action: "Publish rates",
    },
    {
      key: "approval",
      title: "Approval & customer terms",
      detail: approvalDone
        ? "Tax approved and customer terms published"
        : "Swarna Grow checks your tax setup and publishes the customer terms. Contact support if this takes more than a day",
      done: approvalDone,
      external: true,
    },
  ];
}
