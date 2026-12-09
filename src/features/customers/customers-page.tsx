"use client";

import { useMemo, useState } from "react";
import {
  PageTab,
  PageTabs,
  PageTabsBar,
  PageTabsPanel,
} from "@/src/components/common/page-tabs";
import { CustomersAnalyticsTab } from "@/src/features/customers/customers-analytics-tab";
import {
  Download,
  Gift,
  MoreVertical,
  Upload,
  UserCheck,
  UsersRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PermissionGate } from "@/src/components/common/permission-gate";
import { CreateCustomerDialog } from "@/src/features/customers/create-customer-dialog";
import { ACTION } from "@/src/lib/action-permissions";
import { PaginatedDataTable } from "@/src/components/common/paginated-data-table";
import { PageHeader, StatCard, Surface } from "@/src/components/common/page-parts";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { StatusBadge } from "@/src/components/common/status-badge";
import { downloadCsv } from "@/src/lib/download";
import { money } from "@/src/lib/format";
import { emptyPageMeta } from "@/src/lib/cursor-pagination";
import { useCursorPagination } from "@/src/hooks/use-cursor-pagination";
import { ListSearchInput } from "@/src/components/common/list-search-input";
import { useDebouncedValue } from "@/src/hooks/use-debounced-value";
import { useExternalValueSync } from "@/src/hooks/use-external-value-sync";
import {
  listSearchQueryForApi,
  sanitizeListSearchQueryInput,
  shouldSkipListSearchQuery,
} from "@/src/lib/list-date-range";
import {
  useGetBranchesQuery,
  useGetCustomerAnalyticsQuery,
  useGetCustomersQuery,
} from "@/src/store/api/admin-api";
import {
  useActingBranchId,
  useActingBranchKey,
} from "@/src/hooks/use-acting-branch-id";
import { useAppSelector } from "@/src/store/hooks";
import { useSavingsSchemesEnabled } from "@/src/lib/savings-schemes-enabled";
import { ImportCustomersDialog } from "@/src/features/customers/import-customers-dialog";
import { useSavedViews } from "@/src/hooks/use-saved-views";
import { SavedViewsMenu } from "@/src/components/common/saved-views-menu";
import { useUrlAction } from "@/src/hooks/use-url-action";

const CUSTOMER_VIEW_DEFAULTS = { q: "", kyc: "ALL" };

export function CustomersPage() {
  const router = useRouter();
  const { schemesEnabled } = useSavingsSchemesEnabled();
  const globalSearch = useAppSelector((s) => s.ui.globalSearch);
  const [q, setQ] = useExternalValueSync(
    sanitizeListSearchQueryInput(globalSearch),
  );
  const branchId = useActingBranchId();
  const branchKey = useActingBranchKey();
  const [kyc, setKyc] = useState("ALL");
  const openCreate = useUrlAction("create");
  const savedViews = useSavedViews({
    pageKey: "customers",
    value: useMemo(() => ({ q, kyc }), [q, kyc]),
    defaults: CUSTOMER_VIEW_DEFAULTS,
    apply: (next) => {
      if (next.q !== undefined) setQ(next.q);
      if (next.kyc !== undefined) setKyc(next.kyc);
    },
  });
  const debouncedQ = useDebouncedValue(q, 350);
  const pager = useCursorPagination(8, `${debouncedQ}|${branchKey}|${kyc}`);
  const { data, isLoading, isError, error, refetch } = useGetCustomersQuery(
    {
      q: listSearchQueryForApi(debouncedQ),
      branchId,
      kycStatus: kyc === "ALL" ? undefined : kyc,
      ...pager.queryParams,
    },
    { skip: shouldSkipListSearchQuery(debouncedQ) },
  );
  const { data: branchesData } = useGetBranchesQuery({ limit: 100 });
  const analyticsQuery = useGetCustomerAnalyticsQuery({
    branchId,
    period: "THIS_MONTH",
  });
  const branches = useMemo(
    () => branchesData?.items ?? [],
    [branchesData?.items],
  );
  const [importOpen, setImportOpen] = useState(false);
  const branchCodeToId = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of branches) {
      const code = (b as { code?: string }).code;
      if (code) map.set(String(code).toUpperCase(), String(b.id));
    }
    return map;
  }, [branches]);
  if (isLoading) return <PageSkeleton />;
  if (isError || !data) return <QueryError error={error} onRetry={refetch} />;
  const rows = data.items;
  const page = data.page ?? emptyPageMeta();
  const analyticsSummary = analyticsQuery.data?.summary ?? [];
  const metric = (key: string) =>
    analyticsSummary.find((m) => m.key === key)?.value;
  const metricNumber = (key: string): number | undefined => {
    const value = metric(key);
    return typeof value === "number" ? value : undefined;
  };
  const analyticsTotals = analyticsQuery.data?.totals as
    | { kyc?: { verified?: number } }
    | undefined;
  const kycVerified: number =
    typeof analyticsTotals?.kyc?.verified === "number"
      ? analyticsTotals.kyc.verified
      : metricNumber("KYC_VERIFIED") ??
        data.items.filter((x) => x.kyc === "VERIFIED").length;
  const activeSchemesMetric: number | null =
    metricNumber("CUSTOMERS_WITH_ACTIVE_SCHEME") ??
    metricNumber("WITH_ACTIVE_SCHEME") ??
    null;
  const scopeLabel =
    analyticsQuery.data?.scope?.label ??
    (branchId ? "Selected branch" : "All branches");
  const totalCustomers: number =
    metricNumber("TOTAL_CUSTOMERS") ??
    metricNumber("TOTAL") ??
    (typeof data.total === "number" ? data.total : data.items.length);
  return (
    <>
      <PageHeader
        title="Customers"
        description={`${totalCustomers} customer record${totalCustomers === 1 ? "" : "s"} · ${scopeLabel}`}
        actions={
          <>
            <Button variant="outline" data-tour="customers-import" onClick={() => setImportOpen(true)}>
              <Upload />
              Import
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "swarnagrow-customers.csv",
                  ["Customer ID", "Name", "Phone", "Branch", "KYC", "Status"],
                  rows.map((r) => [
                    r.customerNo,
                    r.name,
                    r.phone,
                    r.branch,
                    r.kyc,
                    r.status,
                  ]),
                )
              }
            >
              <Download />
              Export
            </Button>
            <PermissionGate permission={ACTION.customerWrite}>
              <CreateCustomerDialog branches={branches} defaultOpen={openCreate} />
            </PermissionGate>
          </>
        }
      />
      <div className={schemesEnabled ? "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 max-md:[&>*:last-child:nth-child(odd)]:col-span-2" : "grid grid-cols-2 gap-3 sm:gap-4"}>
        <StatCard
          icon={UsersRound}
          label="Total customers"
          value={totalCustomers}
          detail={
            analyticsQuery.isFetching
              ? "Updating totals…"
              : branchId
                ? scopeLabel
                : branches.length
                  ? `Across ${branches.length} branch${branches.length === 1 ? "" : "es"}`
                  : scopeLabel
          }
        />
        <StatCard
          icon={UserCheck}
          label="KYC verified"
          value={kycVerified}
          detail={
            (() => {
              const pending = metric("KYC_PENDING");
              return typeof pending === "number"
                ? `${pending} not verified yet (submitted or not started)`
                : "Verification coverage";
            })()
          }
          tone="green"
        />
        {schemesEnabled ? (
          <StatCard
            icon={Gift}
            label="With active scheme"
            value={activeSchemesMetric ?? "—"}
            detail={
              activeSchemesMetric != null
                ? "Paying, capped or defaulted enrollment"
                : "Open Analytics tab for branch totals"
            }
            tone="gold"
          />
        ) : null}
      </div>
      <PageTabs defaultValue="directory">
        <PageTabsBar sectionLabel="Customers">
          <PageTab value="directory">Directory</PageTab>
          {schemesEnabled ? <PageTab value="analytics">Analytics</PageTab> : null}
        </PageTabsBar>
        <PageTabsPanel value="analytics">
          <CustomersAnalyticsTab />
        </PageTabsPanel>
        <PageTabsPanel value="directory">
      <Surface>
        <div className="grid gap-3 border-b p-4 lg:grid-cols-[minmax(280px,1fr)_220px_auto]">
          <ListSearchInput
            value={q}
            onChange={setQ}
            placeholder={schemesEnabled ? "Name, phone, customer ID or enrollment no." : "Name, phone or customer ID"}
            inputClassName="h-11"
          />
          <Select value={kyc} onValueChange={setKyc}>
            <SelectTrigger className="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All KYC statuses</SelectItem>
              <SelectItem value="VERIFIED">Verified</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="REJECTED">Rejected</SelectItem>
            </SelectContent>
          </Select>
          <SavedViewsMenu
            views={savedViews.views}
            activeView={savedViews.activeView}
            isDefault={savedViews.isDefault}
            onApply={savedViews.applyView}
            onSave={savedViews.saveView}
            onDelete={savedViews.deleteView}
            onReset={savedViews.reset}
          />
        </div>
        <div data-tour="customers-table">
        <PaginatedDataTable
          rows={rows}
          page={page}
          pageIndex={pager.pageIndex}
          onNext={() => pager.goNext(page.nextCursor)}
          onPrevious={pager.goPrevious}
          canPrevious={pager.canPrevious}
          onRowClick={(row) => router.push(`/customers/${row.id}`)}
          columns={[
            {
              key: "customer",
              header: "Customer",
              render: (r) => (
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-full bg-[#f6e8c7] text-xs font-bold text-[#7a1730]">
                    {r.initials}
                  </span>
                  <strong>{r.name}</strong>
                </div>
              ),
            },
            { key: "id", header: "Customer ID", render: (r) => r.customerNo },
            { key: "phone", header: "Phone", render: (r) => r.phone },
            { key: "branch", header: "Branch", render: (r) => r.branch },
            ...(schemesEnabled
              ? [
                  {
                    key: "schemes",
                    header: "Active schemes",
                    render: (r: (typeof rows)[number]) => r.activeSchemes,
                  },
                  {
                    key: "next",
                    header: "Next due",
                    render: (r: (typeof rows)[number]) => (
                      <span>
                        {r.nextDue}
                        <br />
                        <span className="text-xs text-muted-foreground">
                          {money(r.nextDueAmount)}
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: "overdue",
                    header: "Overdue",
                    render: (r: (typeof rows)[number]) => (
                      <span
                        className={
                          r.overdueAmount ? "text-red-600" : "text-emerald-700"
                        }
                      >
                        {money(r.overdueAmount)}
                      </span>
                    ),
                  },
                ]
              : []),
            {
              key: "kyc",
              header: "KYC",
              render: (r) => <StatusBadge status={r.kyc} />,
            },
            {
              key: "status",
              header: "Status",
              render: (r) => <StatusBadge status={r.status} />,
            },
            {
              key: "action",
              header: "",
              render: () => (
                <Button variant="ghost" size="icon-sm">
                  <MoreVertical />
                </Button>
              ),
            },
          ]}
        />
        </div>
      </Surface>
        </PageTabsPanel>
      </PageTabs>
      <ImportCustomersDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        branchCodeToId={branchCodeToId}
        requireBranch={branches.length > 0}
      />
    </>
  );
}
