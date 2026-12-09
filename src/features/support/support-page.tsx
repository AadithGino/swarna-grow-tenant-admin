"use client";

import { codeLabel } from "@/src/lib/code-label";
import { FilterBar, FilterSearch, FilterSelect, ToolbarToggle } from "@/src/components/admin-ui/filter-bar";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Headphones,
} from "lucide-react";
import { PaginatedDataTable } from "@/src/components/common/paginated-data-table";
import {
  PageHeader,
  StatCard,
  Surface,
} from "@/src/components/common/page-parts";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { StatusBadge } from "@/src/components/common/status-badge";
import { GrievanceDetailSheet } from "@/src/features/support/grievance-detail-sheet";
import { CustomerLink } from "@/src/components/common/portal-entity-links";
import { SlaChip } from "@/src/features/support/sla-chip";
import { emptyPageMeta } from "@/src/lib/cursor-pagination";
import { useCursorPagination } from "@/src/hooks/use-cursor-pagination";
import {
  useActingBranchId,
  useActingBranchKey,
} from "@/src/hooks/use-acting-branch-id";
import { useDebouncedValue } from "@/src/hooks/use-debounced-value";
import { FormFieldError } from "@/src/components/common/form-field-error";
import {
  LIST_SEARCH_QUERY_MAX,
  listSearchQueryForApi,
  shouldSkipListSearchQuery,
  validateListSearchQuery,
} from "@/src/lib/list-date-range";
import { useGetGrievancesQuery } from "@/src/store/api/admin-api";
import type { Grievance } from "@/src/types/domain";
import { useSavedViews } from "@/src/hooks/use-saved-views";
import { SavedViewsMenu } from "@/src/components/common/saved-views-menu";

const SUPPORT_VIEW_DEFAULTS = { q: "", status: "ALL", priority: "ALL", overdueOnly: false };

export function SupportPage() {
  // Opened from a notification link: /support?ticket=<id>
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("ticket");
  });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [priority, setPriority] = useState("ALL");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const savedViews = useSavedViews({
    pageKey: "support",
    value: useMemo(() => ({ q, status, priority, overdueOnly }), [q, status, priority, overdueOnly]),
    defaults: SUPPORT_VIEW_DEFAULTS,
    apply: (next) => {
      if (next.q !== undefined) setQ(next.q);
      if (next.status !== undefined) setStatus(next.status);
      if (next.priority !== undefined) setPriority(next.priority);
      if (next.overdueOnly !== undefined) setOverdueOnly(next.overdueOnly);
    },
  });
  const debouncedQ = useDebouncedValue(q, 350);
  const branchId = useActingBranchId();
  const branchKey = useActingBranchKey();
  const pager = useCursorPagination(
    8,
    `${debouncedQ}|${status}|${priority}|${overdueOnly}|${branchKey}`,
  );
  const queryArgs = useMemo(
    () => ({
      q: listSearchQueryForApi(debouncedQ),
      status: status === "ALL" ? undefined : status,
      priority: priority === "ALL" ? undefined : priority,
      overdueOnly: overdueOnly || undefined,
      branchId,
      ...pager.queryParams,
    }),
    [debouncedQ, status, priority, overdueOnly, branchId, pager.queryParams],
  );
  const searchError = validateListSearchQuery(q);
  const query = useGetGrievancesQuery(queryArgs, {
    skip: shouldSkipListSearchQuery(debouncedQ),
  });
  if (query.isLoading) return <PageSkeleton />;
  if (query.isError || !query.data)
    return <QueryError error={query.error} onRetry={query.refetch} />;
  const s = query.data.summary;
  const rows = query.data.items;
  const page = query.data.page ?? emptyPageMeta();
  return (
    <>
      <PageHeader
        eyebrow="Engage & insight"
        title="Support desk"
        description="Customer requests and complaints: assign them, reply, and keep track of reply times."
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 xl:grid-cols-5">
        <StatCard
          icon={Headphones}
          label="Needs action"
          value={(s.open ?? 0) + (s.inProgress ?? 0)}
          detail={`${s.open ?? 0} new · ${s.inProgress ?? 0} in progress`}
          tone={(s.open ?? 0) + (s.inProgress ?? 0) > 0 ? "wine" : "green"}
        />
        <StatCard
          icon={Clock3}
          label="Waiting on customer"
          value={s.waitingForCustomer ?? 0}
          detail="We replied — awaiting the customer"
          tone="cream"
        />
        <StatCard
          icon={AlertTriangle}
          label="Urgent"
          value={s.urgent ?? 0}
          detail="Open tickets marked urgent"
          tone={(s.urgent ?? 0) > 0 ? "red" : "cream"}
        />
        <StatCard
          icon={Clock3}
          label="First reply overdue"
          value={s.overdue ?? 0}
          detail="No reply yet and the reply time has passed"
          tone={(s.overdue ?? 0) > 0 ? "red" : "cream"}
        />
        <StatCard
          icon={CheckCircle2}
          label="Resolved today"
          value={s.resolvedToday ?? 0}
          detail="Closed since midnight"
          tone="green"
        />
      </div>
      <Surface
        title="Customer requests"
        description="Open a request to assign it, reply or change its status"
      >
        <FilterBar
          search={
            <div className="min-w-0 flex-1">
              <FilterSearch
                value={q}
                onChange={(next) => setQ(next.slice(0, LIST_SEARCH_QUERY_MAX))}
                placeholder="Ticket, customer or subject"
              />
              {searchError ? <FormFieldError message={searchError} /> : null}
            </div>
          }
          filters={
            <>
              <FilterSelect
                label="Status"
                value={status}
                onChange={setStatus}
                options={[
                  { value: "ALL", label: "All" },
                  { value: "OPEN", label: "Open" },
                  { value: "IN_PROGRESS", label: "In progress" },
                  { value: "RESOLVED", label: "Resolved" },
                ]}
              />
              <FilterSelect
                label="Priority"
                value={priority}
                onChange={setPriority}
                options={[
                  { value: "ALL", label: "All" },
                  { value: "URGENT", label: "Urgent" },
                  { value: "HIGH", label: "High" },
                ]}
              />
              <ToolbarToggle label="Show only requests past their reply time" pressed={overdueOnly} onPressedChange={setOverdueOnly}>
                Reply overdue
              </ToolbarToggle>
            </>
          }
          actions={
            <SavedViewsMenu
              className="h-9"
              views={savedViews.views}
              activeView={savedViews.activeView}
              isDefault={savedViews.isDefault}
              onApply={savedViews.applyView}
              onSave={savedViews.saveView}
              onDelete={savedViews.deleteView}
              onReset={savedViews.reset}
            />
          }
        />
        <PaginatedDataTable
          rows={rows}
          page={page}
          pageIndex={pager.pageIndex}
          onNext={() => pager.goNext(page.nextCursor)}
          onPrevious={pager.goPrevious}
          canPrevious={pager.canPrevious}
          onRowClick={(r: Grievance) => setSelectedId(r.id)}
          columns={[
            {
              key: "ticket",
              header: "Ticket",
              render: (r) => <strong>{r.ticketNo}</strong>,
            },
            {
              key: "customer",
              header: "Customer",
              render: (r) => (
                <CustomerLink customerId={r.customerId}>{r.customer}</CustomerLink>
              ),
            },
            {
              key: "subject",
              header: "Subject",
              render: (r) => (
                <span className="max-w-[340px] truncate">{r.subject}</span>
              ),
            },
            { key: "category", header: "Category", render: (r) => codeLabel(r.category) },
            {
              key: "priority",
              header: "Priority",
              render: (r) => <StatusBadge status={r.priority} />,
            },
            { key: "assignee", header: "Assignee", render: (r) => r.assignee },
            {
              key: "sla",
              header: "SLA",
              render: (r) => (
                <SlaChip
                  sla={r.sla}
                  slaOverdue={r.sla.includes("Overdue")}
                  firstResponded={r.status !== "OPEN"}
                />
              ),
            },
            {
              key: "status",
              header: "Status",
              render: (r) => <StatusBadge status={r.status} />,
            },
          ]}
        />
      </Surface>
      <GrievanceDetailSheet
        grievanceId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </>
  );
}
