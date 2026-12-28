"use client";

import dynamic from "next/dynamic";
import { PageSkeleton } from "@/src/components/common/query-state";
import { useTenantAdminSessionGate } from "@/src/hooks/use-tenant-admin-session-ready";
import { isKnownPortalSection } from "@/src/lib/portal-routes";
import { SavingsSchemesGate } from "@/src/components/layout/savings-schemes-gate";
import { CustomerRouter } from "./customer-router";
import { AgentRouter } from "./agent-router";
import { CustomerLegacyPayRedirect } from "@/src/features/customer/customer-legacy-pay-redirect";

const options = { loading: () => <PageSkeleton /> };
const LoginPage = dynamic(
  () => import("@/src/features/auth/login-page").then((m) => m.LoginPage),
  options,
);
const DashboardPage = dynamic(
  () =>
    import("@/src/features/dashboard/dashboard-page").then(
      (m) => m.DashboardPage,
    ),
  options,
);
const CustomersPage = dynamic(
  () =>
    import("@/src/features/customers/customers-page").then(
      (m) => m.CustomersPage,
    ),
  options,
);
const CustomerDetailPage = dynamic(
  () =>
    import("@/src/features/customers/customer-detail-page").then(
      (m) => m.CustomerDetailPage,
    ),
  options,
);
const EnrollmentsPage = dynamic(
  () =>
    import("@/src/features/enrollments/enrollments-page").then(
      (m) => m.EnrollmentsPage,
    ),
  options,
);
const EnrollmentDetailPage = dynamic(
  () =>
    import("@/src/features/enrollments/enrollment-detail-page").then(
      (m) => m.EnrollmentDetailPage,
    ),
  options,
);
const DuesPage = dynamic(
  () => import("@/src/features/dues/dues-page").then((m) => m.DuesPage),
  options,
);
const CollectionsPage = dynamic(
  () =>
    import("@/src/features/collections/collections-page").then(
      (m) => m.CollectionsPage,
    ),
  options,
);
const CashControlPage = dynamic(
  () =>
    import("@/src/features/cash/cash-control-page").then(
      (m) => m.CashControlPage,
    ),
  options,
);
const MaturityPage = dynamic(
  () =>
    import("@/src/features/maturity/maturity-page").then((m) => m.MaturityPage),
  options,
);
const TodaysRatesPage = dynamic(
  () =>
    import("@/src/features/rates/todays-rates-page").then((m) => m.TodaysRatesPage),
  options,
);
const GoldRatesPage = dynamic(
  () =>
    import("@/src/features/gold/gold-rates-page").then((m) => m.GoldRatesPage),
  options,
);
const ReportsPage = dynamic(
  () =>
    import("@/src/features/reports/reports-page").then((m) => m.ReportsPage),
  { loading: () => <PageSkeleton cards={5} />, ssr: false },
);
const SchemesPage = dynamic(
  () =>
    import("@/src/features/schemes/schemes-page").then((m) => m.SchemesPage),
  options,
);
const PlanBuilderWizard = dynamic(
  () =>
    import("@/src/features/schemes/plan-builder-wizard").then(
      (m) => m.PlanBuilderWizard,
    ),
  options,
);
const PlanDetailPage = dynamic(
  () =>
    import("@/src/features/schemes/plan-detail-page").then(
      (m) => m.PlanDetailPage,
    ),
  options,
);
const StaffBranchesPage = dynamic(
  () =>
    import("@/src/features/access/staff-branches-page").then(
      (m) => m.StaffBranchesPage,
    ),
  options,
);
const StaffDetailPage = dynamic(
  () =>
    import("@/src/features/access/staff-detail-page").then(
      (m) => m.StaffDetailPage,
    ),
  options,
);
const BranchDetailPage = dynamic(
  () =>
    import("@/src/features/access/branch-detail-page").then(
      (m) => m.BranchDetailPage,
    ),
  options,
);
const SupportPage = dynamic(
  () =>
    import("@/src/features/support/support-page").then((m) => m.SupportPage),
  options,
);
const AuditPage = dynamic(
  () => import("@/src/features/audit/audit-page").then((m) => m.AuditPage),
  options,
);
const SettingsPage = dynamic(
  () =>
    import("@/src/features/settings/settings-page").then((m) => m.SettingsPage),
  options,
);
const AiraSellQuotesPage = dynamic(
  () => import("@/src/features/aira/aira-sell-quotes-page").then((m) => m.AiraSellQuotesPage),
  options,
);
const GoldLeaseOverviewPage = dynamic(
  () => import("@/src/features/gold-lease/gold-lease-pages").then((m) => m.GoldLeaseOverviewPage),
  options,
);
const GoldLeaseDetailPage = dynamic(
  () => import("@/src/features/gold-lease/gold-lease-pages").then((m) => m.GoldLeaseDetailPage),
  options,
);
const GoldLeaseReturnsDuePage = dynamic(
  () => import("@/src/features/gold-lease/gold-lease-pages").then((m) => m.GoldLeaseReturnsDuePage),
  options,
);
const DigitalMetalsWorkspacePage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-workspace-page").then(
      (m) => m.DigitalMetalsWorkspacePage,
    ),
  options,
);
const DigitalMetalsConfigPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-config-page").then(
      (m) => m.DigitalMetalsConfigPage,
    ),
  options,
);
const DigitalMetalsPurchasesPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-purchases-page").then(
      (m) => m.DigitalMetalsPurchasesPage,
    ),
  options,
);
const DigitalMetalsPurchaseDetailPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-purchases-page").then(
      (m) => m.DigitalMetalsPurchaseDetailPage,
    ),
  options,
);
const DigitalMetalsPaymentExceptionsPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-payment-exceptions-page").then(
      (m) => m.DigitalMetalsPaymentExceptionsPage,
    ),
  options,
);
const DigitalMetalsSellsPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-sells-page").then(
      (m) => m.DigitalMetalsSellsPage,
    ),
  options,
);
const DigitalMetalsSellDetailPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-sells-page").then(
      (m) => m.DigitalMetalsSellDetailPage,
    ),
  options,
);
const DigitalMetalsPayoutsPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-payouts-page").then(
      (m) => m.DigitalMetalsPayoutsPage,
    ),
  options,
);
const DigitalMetalsPayoutDetailPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-payout-detail-page").then(
      (m) => m.DigitalMetalsPayoutDetailPage,
    ),
  options,
);
const DigitalMetalsRedemptionCatalogPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-redemption-pages").then(
      (m) => m.DigitalMetalsRedemptionCatalogPage,
    ),
  options,
);
const DigitalMetalsRedemptionOrdersPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-redemption-pages").then(
      (m) => m.DigitalMetalsRedemptionOrdersPage,
    ),
  options,
);
const DigitalMetalsRedemptionOrderDetailPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-redemption-pages").then(
      (m) => m.DigitalMetalsRedemptionOrderDetailPage,
    ),
  options,
);
const DigitalMetalsRedemptionFulfilmentQueuePage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-redemption-pages").then(
      (m) => m.DigitalMetalsRedemptionFulfilmentQueuePage,
    ),
  options,
);
const DigitalMetalsProcurementPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-procurement-page").then(
      (m) => m.DigitalMetalsProcurementPage,
    ),
  options,
);
const DigitalMetalsHedgePage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-hedge-page").then(
      (m) => m.DigitalMetalsHedgePage,
    ),
  options,
);
const DigitalMetalsBankVerificationPage = dynamic(
  () =>
    import("@/src/features/digital-metals/digital-metals-bank-verification-page").then(
      (m) => m.DigitalMetalsBankVerificationPage,
    ),
  options,
);
const EcommerceStoreOverviewPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-store-overview-page").then(
      (m) => m.EcommerceStoreOverviewPage,
    ),
  options,
);
const EcommerceCatalogPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-catalog-page").then(
      (m) => m.EcommerceCatalogPage,
    ),
  options,
);
const EcommerceCategoriesPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-categories-page").then(
      (m) => m.EcommerceCategoriesPage,
    ),
  options,
);
const EcommerceCampaignsPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-campaigns-page").then(
      (m) => m.EcommerceCampaignsPage,
    ),
  options,
);
const EcommerceBannersPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-banners-page").then(
      (m) => m.EcommerceBannersPage,
    ),
  options,
);
const EcommerceBookingsPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-bookings-page").then(
      (m) => m.EcommerceBookingsPage,
    ),
  { loading: () => <PageSkeleton cards={3} /> },
);
const EcommerceBookingDetailPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-booking-detail-page").then(
      (m) => m.EcommerceBookingDetailPage,
    ),
  { loading: () => <PageSkeleton cards={3} /> },
);
const EcommerceBookingPoliciesPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-booking-policies-page").then(
      (m) => m.EcommerceBookingPoliciesPage,
    ),
  { loading: () => <PageSkeleton cards={3} /> },
);
const EcommerceProductEditorPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-product-dialog").then(
      (m) => m.EcommerceProductEditorPage,
    ),
  options,
);
const EcommerceGoldRatesPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-gold-rates-page").then(
      (m) => m.EcommerceGoldRatesPage,
    ),
  options,
);
const EcommerceTaxSettingsPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-tax-settings-page").then(
      (m) => m.EcommerceTaxSettingsPage,
    ),
  options,
);
const EcommerceInventoryPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-inventory-page").then(
      (m) => m.EcommerceInventoryPage,
    ),
  options,
);
const EcommerceFulfilmentPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-fulfilment-page").then(
      (m) => m.EcommerceFulfilmentPage,
    ),
  options,
);
const EcommerceOrdersPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-orders-page").then(
      (m) => m.EcommerceOrdersPage,
    ),
  options,
);
const EcommerceOrderDetailPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-orders-page").then(
      (m) => m.EcommerceOrderDetailPage,
    ),
  options,
);
const EcommerceCourierCodWorkspacePage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-courier-cod-workspace-page").then(
      (m) => m.EcommerceCourierCodWorkspacePage,
    ),
  options,
);
const EcommercePaymentExceptionsPage = dynamic(
  () =>
    import("@/src/features/ecommerce/ecommerce-payment-exceptions-page").then(
      (m) => m.EcommercePaymentExceptionsPage,
    ),
  options,
);
const PaymentsNeedingAttentionPage = dynamic(
  () =>
    import("@/src/features/payments/payments-needing-attention-page").then(
      (m) => m.PaymentsNeedingAttentionPage,
    ),
  options,
);
const AlertsPage = dynamic(
  () => import("@/src/features/alerts/alerts-page").then((m) => m.AlertsPage),
  options,
);
const PortalNotFoundPage = dynamic(
  () =>
    import("@/src/features/errors/portal-not-found-page").then(
      (m) => m.PortalNotFoundPage,
    ),
  options,
);
const PlatformLoginPage = dynamic(
  () =>
    import("@/src/features/platform/platform-login-page").then(
      (m) => m.PlatformLoginPage,
    ),
  options,
);
const PlatformDashboardPage = dynamic(
  () =>
    import("@/src/features/platform/platform-dashboard-page").then(
      (m) => m.PlatformDashboardPage,
    ),
  options,
);
const PlatformTenantsPage = dynamic(
  () =>
    import("@/src/features/platform/platform-tenants-page").then(
      (m) => m.PlatformTenantsPage,
    ),
  options,
);
const PlatformTenantCreatePage = dynamic(
  () =>
    import("@/src/features/platform/platform-tenant-create-page").then(
      (m) => m.PlatformTenantCreatePage,
    ),
  options,
);
const PlatformTenantDetailPage = dynamic(
  () =>
    import("@/src/features/platform/platform-tenant-detail-page").then(
      (m) => m.PlatformTenantDetailPage,
    ),
  options,
);
const PlatformPlansPage = dynamic(
  () =>
    import("@/src/features/platform/platform-plans-page").then(
      (m) => m.PlatformPlansPage,
    ),
  options,
);
const PlatformMonitoringPage = dynamic(
  () =>
    import("@/src/features/platform/platform-monitoring-page").then(
      (m) => m.PlatformMonitoringPage,
    ),
  options,
);
const PlatformServerPage = dynamic(
  () =>
    import("@/src/features/platform/platform-server-page").then(
      (m) => m.PlatformServerPage,
    ),
  options,
);
const PlatformAuditPage = dynamic(
  () =>
    import("@/src/features/platform/platform-audit-page").then(
      (m) => m.PlatformAuditPage,
    ),
  options,
);
const PlatformSettingsPage = dynamic(
  () =>
    import("@/src/features/platform/platform-settings-page").then(
      (m) => m.PlatformSettingsPage,
    ),
  options,
);
const PlatformDemoTemplatesPage = dynamic(
  () =>
    import("@/src/features/platform/platform-demo-templates-page").then(
      (m) => m.PlatformDemoTemplatesPage,
    ),
  options,
);
const PlatformDemoTemplateDetailPage = dynamic(
  () =>
    import("@/src/features/platform/platform-demo-template-detail-page").then(
      (m) => m.PlatformDemoTemplateDetailPage,
    ),
  options,
);
const PlatformDemoInstancesPage = dynamic(
  () =>
    import("@/src/features/platform/platform-demo-instances-page").then(
      (m) => m.PlatformDemoInstancesPage,
    ),
  options,
);
const PlatformDemoInstanceDetailPage = dynamic(
  () =>
    import("@/src/features/platform/platform-demo-instance-detail-page").then(
      (m) => m.PlatformDemoInstanceDetailPage,
    ),
  options,
);
const PlatformLandingDemoRequestsPage = dynamic(
  () =>
    import("@/src/features/platform/platform-landing-demo-requests-page").then(
      (m) => m.PlatformLandingDemoRequestsPage,
    ),
  options,
);
const PlatformLandingDemoRequestDetailPage = dynamic(
  () =>
    import("@/src/features/platform/platform-landing-demo-request-detail-page").then(
      (m) => m.PlatformLandingDemoRequestDetailPage,
    ),
  options,
);
const BackupDownloadPage = dynamic(
  () => import("@/src/features/backup/backup-download-page").then((m) => m.BackupDownloadPage),
  { ssr: false },
);
const DemoEntryPage = dynamic(
  () => import("@/src/features/demo/demo-entry-page").then((m) => m.DemoEntryPage),
  options,
);
const LegalPage = dynamic(
  () => import("@/src/features/legal/legal-page").then((m) => m.LegalPage),
  { loading: () => null },
);
// Public marketing page: no admin skeleton while it loads.
/** PhonePe return bridge. Also reachable here so one HTML shell serves every URL on static hosts. */
const PaymentReturnBridgePage = dynamic(
  () =>
    import("@/src/features/customer/flutter-payment-return-bridge").then(
      (m) => m.FlutterPaymentReturnBridgePage,
    ),
  { loading: () => null },
);

const LandingPage = dynamic(
  () => import("@/src/features/landing/landing-page").then((m) => m.LandingPage),
  { loading: () => null },
);

function PlatformRouter({ slug }: { slug: string[] }) {
  const [, section, id, detail] = slug;
  if (section === "login") return <PlatformLoginPage />;
  if (!section) return <PlatformDashboardPage />;
  if (section === "tenants") {
    if (id === "new") return <PlatformTenantCreatePage />;
    if (id)
      return (
        <PlatformTenantDetailPage
          tenantId={id}
          initialTab={detail ?? "overview"}
        />
      );
    return <PlatformTenantsPage />;
  }
  if (section === "plans") return <PlatformPlansPage />;
  if (section === "templates") return <PortalNotFoundPage path={slug.join("/")} />;
  if (section === "demos") {
    if (id === "requests") {
      if (detail) return <PlatformLandingDemoRequestDetailPage requestId={detail} />;
      return <PlatformLandingDemoRequestsPage />;
    }
    if (id === "templates" && detail) return <PlatformDemoTemplateDetailPage templateId={detail} />;
    if (id === "instances") {
      if (detail && detail !== "new") return <PlatformDemoInstanceDetailPage instanceId={detail} />;
      return <PlatformDemoInstancesPage />;
    }
    return <PlatformDemoTemplatesPage />;
  }
  if (section === "monitoring") return <PlatformMonitoringPage />;
  if (section === "server") return <PlatformServerPage />;
  if (section === "audit") return <PlatformAuditPage />;
  if (section === "settings") return <PlatformSettingsPage />;
  return <PortalNotFoundPage path={slug.join("/")} />;
}

export function PortalRouter({ slug }: { slug: string[] }) {
  const tenantSession = useTenantAdminSessionGate();

  if (slug.length === 0) {
    if (tenantSession === "pending") return null;
    if (tenantSession === "signed-out") return <LandingPage />;
  }

  if (slug[0] === "customer") return <CustomerRouter slug={slug} />;
  if (slug[0] === "agent") return <AgentRouter slug={slug} />;
  if (slug[0] === "platform") return <PlatformRouter slug={slug} />;
  if (slug[0] === "demo" && slug[1]) return <DemoEntryPage publicId={slug[1]} />;
  if (slug[0] === "landing") return <LandingPage />;
  if (slug[0] === "payment-return") return <PaymentReturnBridgePage />;
  if (slug[0] === "backup" && slug[1]) return <BackupDownloadPage code={slug[1]} />;
  // Public Terms / Privacy per jeweller: /legal/{TENANT_CODE}/terms | privacy
  if (slug[0] === "legal" && slug[1] && (slug[2] === "terms" || slug[2] === "privacy"))
    return <LegalPage tenantCode={slug[1]} kind={slug[2]} />;
  if (slug[0] === "pay" && slug[1])
    return <CustomerLegacyPayRedirect linkToken={slug[1]} />;
  const [section = "dashboard", id, action] = slug;
  if (section === "login") return <LoginPage />;
  if (!isKnownPortalSection(section)) {
    return <PortalNotFoundPage path={slug.join("/")} />;
  }
  let page: React.ReactNode;
  switch (section) {
    case "dashboard":
      page = <DashboardPage />;
      break;
    case "customers":
      page = id ? <CustomerDetailPage id={id} /> : <CustomersPage />;
      break;
    case "enrollments":
      page = id ? <EnrollmentDetailPage id={id} /> : <EnrollmentsPage />;
      break;
    case "dues":
      page = <DuesPage />;
      break;
    case "collections":
      page = <CollectionsPage />;
      break;
    case "cash-control":
      page = <CashControlPage />;
      break;
    case "payments":
      page = id === "needing-attention" ? <PaymentsNeedingAttentionPage /> : <PortalNotFoundPage path={slug.join("/")} />;
      break;
    case "maturity":
      page = <MaturityPage />;
      break;
    case "gold-rates":
      page = <GoldRatesPage />;
      break;
    case "rates":
      page = <TodaysRatesPage />;
      break;
    case "reports":
      page = <ReportsPage />;
      break;
    case "schemes":
      if (id === "new") page = <PlanBuilderWizard />;
      else if (id && action === "duplicate")
        page = <PlanBuilderWizard duplicateFromPlanId={id} />;
      else if (id && action === "edit")
        page = <PlanBuilderWizard planId={id} />;
      else if (id) page = <PlanDetailPage planId={id} />;
      else page = <SchemesPage />;
      break;
    case "staff-branches":
      if (id === "staff" && action) page = <StaffDetailPage staffId={action} />;
      else if (id === "branches" && action)
        page = <BranchDetailPage branchId={action} />;
      else page = <StaffBranchesPage />;
      break;
    case "support":
      page = <SupportPage />;
      break;
    case "sell-quotes":
      page = <AiraSellQuotesPage />;
      break;
    case "audit":
      page = <AuditPage />;
      break;
    case "digital-metals": {
      let dmInner: React.ReactNode;
      if (id === "settings")
        dmInner = <DigitalMetalsConfigPage section="settings" />;
      else if (id === "rates")
        dmInner = <DigitalMetalsConfigPage section="rates" />;
      else if (id === "quote")
        dmInner = <DigitalMetalsConfigPage section="quote" />;
      else if (id === "purchases" && action)
        dmInner = <DigitalMetalsPurchaseDetailPage orderId={action} />;
      else if (id === "purchases") dmInner = <DigitalMetalsPurchasesPage />;
      else if (id === "payment-exceptions")
        dmInner = <DigitalMetalsPaymentExceptionsPage />;
      else if (id === "sells" && action)
        dmInner = <DigitalMetalsSellDetailPage orderId={action} />;
      else if (id === "sells") dmInner = <DigitalMetalsSellsPage />;
      else if (id === "payouts" && action)
        dmInner = <DigitalMetalsPayoutDetailPage payoutId={action} />;
      else if (id === "payouts") dmInner = <DigitalMetalsPayoutsPage />;
      else if (id === "redemption" && action === "orders" && slug[3])
        dmInner = <DigitalMetalsRedemptionOrderDetailPage orderId={slug[3]} />;
      else if (id === "redemption" && action === "orders")
        dmInner = <DigitalMetalsRedemptionOrdersPage />;
      else if (id === "redemption" && action === "fulfilment")
        dmInner = <DigitalMetalsRedemptionFulfilmentQueuePage />;
      else if (id === "redemption" && action === "catalogue")
        dmInner = <DigitalMetalsRedemptionCatalogPage />;
      else if (id === "hedge") dmInner = <DigitalMetalsHedgePage />;
      else if (id === "procurement") dmInner = <DigitalMetalsProcurementPage />;
      else if (id === "bank-verification")
        dmInner = <DigitalMetalsBankVerificationPage />;
      else if (id === "leases" && action)
        dmInner = <GoldLeaseDetailPage leaseId={action} />;
      else if (id === "leases") dmInner = <GoldLeaseOverviewPage />;
      else if (id === "lease-returns") dmInner = <GoldLeaseReturnsDuePage />;
      else dmInner = <DigitalMetalsWorkspacePage />;
      page = dmInner;
      break;
    }
    case "ecommerce":
      if (id === "categories") page = <EcommerceCategoriesPage />;
      else if (id === "campaigns") page = <EcommerceCampaignsPage />;
      else if (id === "banners") page = <EcommerceBannersPage />;
      else if (id === "gold-rates") page = <EcommerceGoldRatesPage />;
      else if (id === "tax") page = <EcommerceTaxSettingsPage />;
      else if (id === "inventory") page = <EcommerceInventoryPage />;
      else if (id === "fulfilment") page = <EcommerceFulfilmentPage />;
      else if (id === "orders" && action)
        page = <EcommerceOrderDetailPage orderId={action} />;
      else if (id === "orders") page = <EcommerceOrdersPage />;
      else if (id === "bookings" && action)
        page = <EcommerceBookingDetailPage bookingId={action} />;
      else if (id === "bookings") page = <EcommerceBookingsPage />;
      else if (id === "booking-policies") page = <EcommerceBookingPoliciesPage />;
      else if (id === "courier-cod")
        page = <EcommerceCourierCodWorkspacePage />;
      else if (id === "payment-exceptions")
        page = <EcommercePaymentExceptionsPage />;
      else if (id === "products" && action === "new") page = <EcommerceProductEditorPage />;
      else if (id === "products" && action) page = <EcommerceProductEditorPage productId={action} />;
      else if (id === "catalog" || id === "products") page = <EcommerceCatalogPage />;
      else page = <EcommerceStoreOverviewPage />;
      break;
    case "settings":
      if (id === "subscription")
        page = <SettingsPage initialTab="subscription" />;
      else if (id === "branding") page = <SettingsPage initialTab="branding" />;
      else if (id === "operations")
        page = <SettingsPage initialTab="operations" />;
      else if (id === "profile") page = <SettingsPage initialTab="profile" />;
      else if (id === "business-gst") page = <SettingsPage initialTab="business-gst" />;
      else if (id === "data-backup") page = <SettingsPage initialTab="data-backup" />;
      else if (id === "otp-usage") page = <SettingsPage initialTab="otp-usage" />;
      else page = <SettingsPage />;
      break;
    case "alerts":
      page = <AlertsPage />;
      break;
    default:
      page = <PortalNotFoundPage path={slug.join("/")} />;
  }
  const schemeSections = new Set([
    "enrollments",
    "dues",
    "collections",
    "cash-control",
    "maturity",
    "gold-rates",
    "schemes",
  ]);
  if (schemeSections.has(section)) {
    return <SavingsSchemesGate>{page}</SavingsSchemesGate>;
  }
  return page;
}
