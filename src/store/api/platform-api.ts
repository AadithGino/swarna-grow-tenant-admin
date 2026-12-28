import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type {
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
  FetchBaseQueryMeta,
} from "@reduxjs/toolkit/query";
import { rtkDataResult, rtkErrorResult } from "@/src/lib/rtk-query-result";
import { apiOrigin, env } from "@/src/config/env";
import {
  handlePlatformUnauthorized,
  isUnauthorizedFetchError,
} from "@/src/lib/auth-logout";
import { TOKEN_KEYS } from "@/src/lib/auth-token-storage";
import { normalizeFetchBaseQueryError } from "@/src/lib/api-error";
import type { AppDispatch } from "@/src/store";
import {
  authRefreshGuard,
  refreshAfterUnauthorized,
  retryAuthorizedRequest,
  shouldAttemptAuthRefresh,
  shouldForceAuthLogout,
} from "@/src/lib/auth-base-query-refresh";
import { readContractResponseBody } from "@/src/lib/contract-response";
import type {
  OnlinePaymentsSummary,
  OtpEventRow,
  OtpEventsPage,
  OtpUsage,
  PlatformOnlinePayments,
  PlatformOtpUsage,
} from "@/src/types/usage-reports";
import { newIdempotencyKey } from "@/src/lib/idempotency";
import { ensureMutationJsonBody } from "@/src/lib/rtk-mutation-body";
import { platformMockRequest } from "@/src/mocks/platform-server";
import {
  emptyPageMeta,
  type ListPageMeta,
} from "@/src/lib/cursor-pagination";
import type { AuditLog, BranchPaymentAccount, ErrorLog, PlatformDashboardSummary, PlatformInvoice, PlatformPlan, PlatformTenantDetail, PlatformTenantListResponse, PlatformTenantRow, UsageMetric, WebhookFailure } from "@/src/types/platform";
import type {
  CopyDemoLinkResult,
  CreateDemoInstanceResult,
  DemoInstance,
  DemoInstanceListResponse,
  DemoTemplate,
  DemoTemplateVersion,
  RegisterDemoTemplateResult,
  RotateDemoLinkResult,
  LandingDemoRequest,
  LandingDemoRequestListResponse,
  LandingDemoShareLink,
} from "@/src/types/platform";

export type PlatformAuditLogsResult = {
  items: AuditLog[];
  page: ListPageMeta;
};

function auditPageFromMeta(
  meta: Record<string, unknown> | undefined,
  fallbackLimit: number,
): ListPageMeta {
  if (!meta) return emptyPageMeta(fallbackLimit);
  return {
    nextCursor:
      meta.nextCursor != null ? String(meta.nextCursor) : null,
    hasMore: Boolean(meta.hasMore),
    limit: Number(meta.limit) || fallbackLimit,
    total: typeof meta.total === "number" ? meta.total : undefined,
  };
}

function toUsageMetric(block: unknown): UsageMetric {
  if (block && typeof block === "object" && "used" in block) {
    const row = block as { used: number; limit?: number | null; percent?: number | null; percentage?: number | null; resetDate?: string };
    return {
      used: row.used ?? 0,
      limit: row.limit ?? null,
      percentage: row.percent ?? row.percentage ?? 0,
      ...(row.resetDate ? { resetDate: row.resetDate } : {}),
    };
  }
  return { used: 0, limit: null, percentage: 0 };
}

/** Maps GET /platform/tenants/:id to PlatformTenantDetail (supports legacy nested usage). */
export function normalizeTenantDetail(raw: Record<string, unknown>): PlatformTenantDetail {
  const usage = (raw.usage ?? {}) as Record<string, unknown>;
  const hasFlatUsage = typeof usage.activeCustomers === "number";
  const hasUsageDetail = raw.usageDetail && typeof raw.usageDetail === "object";

  if (hasFlatUsage && hasUsageDetail) return raw as PlatformTenantDetail;

  const usageDetail = hasUsageDetail
    ? (raw.usageDetail as Record<string, UsageMetric>)
    : {
        activeCustomers: toUsageMetric(usage.activeCustomers),
        branches: toUsageMetric(usage.branches),
        staff: toUsageMetric(usage.staff),
        schemePlans: toUsageMetric(usage.schemePlans),
      };

  const flatUsage = hasFlatUsage
    ? (usage as PlatformTenantDetail["usage"])
    : {
        activeCustomers: toUsageMetric(usage.activeCustomers).used,
        branches: toUsageMetric(usage.branches).used,
        staff: toUsageMetric(usage.staff).used,
      };

  const integrations = (raw.integrations ?? {}) as PlatformTenantDetail["integrations"];

  return {
    ...(raw as PlatformTenantDetail),
    usage: flatUsage,
    usageDetail,
    provisioning: (raw.provisioning as PlatformTenantDetail["provisioning"]) ?? {
      paymentGatewayConfigured: Boolean(integrations?.paymentGateway?.configured),
      readyToGoLive: false,
    },
    owner: (raw.owner as PlatformTenantDetail["owner"]) ?? { id: "", name: "—", mobile: "—", email: "" },
    flags: (raw.flags as Record<string, boolean>) ?? {},
    effectiveFlags: (raw.effectiveFlags as Record<string, boolean>) ?? {},
  };
}

/** Demo Builder APIs may return Mongo `_id`; UI contracts use `id`. */
function withEntityId<T extends { id?: string }>(raw: T): T {
  if (!raw || typeof raw !== "object") return raw;
  const record = raw as T & { _id?: string };
  const id = String(record.id ?? record._id ?? "");
  const { _id: _ignored, ...rest } = record;
  return { ...(rest as T), id };
}

export function normalizeTenantListPayload(data: unknown): PlatformTenantListResponse {
  if (data && typeof data === "object" && "rows" in data) return data as PlatformTenantListResponse;
  const rows = Array.isArray(data) ? (data as PlatformTenantRow[]) : [];
  return {
    rows,
    meta: {
      summary: {
        total: rows.length,
        active: rows.filter((r) => r.status === "ACTIVE").length,
        pendingSetup: rows.filter((r) => r.status === "PENDING_SETUP").length,
        suspended: rows.filter((r) => r.status === "SUSPENDED").length,
        cancelled: rows.filter((r) => r.status === "CANCELLED").length,
        atCustomerLimit: rows.filter((r) => {
          const limit = r.usage.limits?.activeCustomers;
          if (limit == null || limit <= 0) return false;
          return r.usage.activeCustomers >= Math.ceil(limit * 0.9);
        }).length,
      },
    },
  };
}

function tenantListParams(params: { q?: string; status?: string; tier?: string }) {
  return {
    ...(params.q?.trim() ? { q: params.q.trim() } : {}),
    ...(params.status && params.status !== "ALL" ? { status: params.status } : {}),
    ...(params.tier && params.tier !== "ALL" ? { tier: params.tier } : {}),
  };
}

function webhookFailureParams(params: { provider?: string; limit?: number; cursor?: string }) {
  return {
    limit: params.limit ?? 50,
    ...(params.cursor ? { cursor: params.cursor } : {}),
    ...(params.provider && params.provider !== "ALL" ? { provider: params.provider } : {}),
  };
}

export type WebhookFailuresResponse = { rows: WebhookFailure[]; meta: { total?: number; hasMore?: boolean; nextCursor?: string | null; limit?: number } };
export type PlatformErrorLogsResponse = { rows: ErrorLog[]; meta: { total?: number; limit?: number } };

export type PlatformLivenessHealth = { status: string; timestamp: string };
export type PlatformReadinessHealth = { ok: boolean; database: string; queue: string; workers: string };
export type PlatformServerStatus = {
  checkedAt: string;
  health: {
    api: string;
    ready: boolean;
    database: string;
    queue: string;
    workers: string;
    workerRoles?: string;
  };
  host: {
    hostname: string;
    uptimeSeconds: number;
    cpu: { cores: number; usagePercent: number | null; sampleMs?: number; load1: number; load5: number; load15: number };
    memory: { totalBytes: number; usedBytes: number; freeBytes: number; availableBytes?: number; usedPercent: number | null };
    disk: { path: string; totalBytes: number; usedBytes: number; freeBytes: number; usedPercent: number | null };
  };
  processes: Array<{
    name: string;
    status: string;
    pid?: number | null;
    cpuPercent?: number | null;
    memoryBytes?: number | null;
    restarts?: number | null;
    uptimeSeconds?: number | null;
  }>;
  logs: Record<string, { out: string[]; error: string[] }>;
  logLines: number;
};

type PlatformArgs = FetchArgs & { mockKey: string; mockParams?: Record<string, unknown> };
type PlatformBaseQueryExtra = { _authRetry?: boolean };

const liveBaseQuery = fetchBaseQuery({
  baseUrl: env.apiBaseUrl,
  responseHandler: readContractResponseBody,
  prepareHeaders: (headers) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem(TOKEN_KEYS.platform.access);
      if (token) headers.set("Authorization", `Bearer ${token}`);
    }
    headers.set("Accept", "application/json");
    return headers;
  },
});

const baseQuery: BaseQueryFn<
  PlatformArgs,
  unknown,
  FetchBaseQueryError,
  PlatformBaseQueryExtra,
  FetchBaseQueryMeta
> = async (args, api, extra) => {
  if (env.useMocks) {
    try {
      return rtkDataResult(
        await platformMockRequest({
          mockKey: args.mockKey,
          params: args.mockParams ?? (args.params as Record<string, unknown>),
          body: args.body as Record<string, unknown>,
        }),
      );
    } catch (error) {
      return rtkErrorResult({
        status: "CUSTOM_ERROR",
        error: error instanceof Error ? error.message : "Mock request failed",
      });
    }
  }
  const headers = new Headers(args.headers as HeadersInit | undefined);
  const method = String(args.method ?? "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    headers.set("X-Idempotency-Key", newIdempotencyKey());
  }
  const preparedArgs = ensureMutationJsonBody({ ...args, headers });
  const requestUrl = String(args.url ?? "");
  const guard = authRefreshGuard(requestUrl, extra, [
    "/platform/auth/refresh",
    "/platform/auth/login",
  ]);
  const dispatch = api.dispatch as AppDispatch;

  let result = await liveBaseQuery(preparedArgs, api, extra);

  if (shouldAttemptAuthRefresh(result.error, guard, env.useMocks)) {
    const refreshed = await refreshAfterUnauthorized("platform", guard);
    if (refreshed) {
      result = await retryAuthorizedRequest(
        liveBaseQuery,
        preparedArgs,
        api,
        extra,
      );
    } else if (shouldForceAuthLogout("platform", true)) {
      handlePlatformUnauthorized(dispatch);
    }
  } else if (
    !env.useMocks &&
    isUnauthorizedFetchError(result.error) &&
    !guard.skipRefresh &&
    shouldForceAuthLogout("platform", false)
  ) {
    handlePlatformUnauthorized(dispatch);
  }

  if (result.error) {
    return rtkErrorResult(
      normalizeFetchBaseQueryError(result.error),
      result.meta,
    );
  }
  if (result.data && typeof result.data === "object" && "success" in result.data) {
    const body = result.data as { success: boolean; data: unknown; meta?: Record<string, unknown> };
    const url = String(args.url ?? "");
    if (url === "/platform/tenants" && body.meta) {
      return rtkDataResult(
        {
          rows: body.data as PlatformTenantRow[],
          meta: body.meta,
        } satisfies PlatformTenantListResponse,
        result.meta,
      );
    }
    if (/^\/platform\/tenants\/[^/]+\/otp-usage\/events$/.test(url)) {
      return rtkDataResult(
        {
          items: (body.data ?? []) as OtpEventRow[],
          nextCursor: (body.meta?.nextCursor as string | null | undefined) ?? null,
        } satisfies OtpEventsPage,
        result.meta,
      );
    }
    if (url === "/platform/webhook-failures" && body.meta) {
      return rtkDataResult(
        {
          rows: body.data as WebhookFailure[],
          meta: body.meta,
        } satisfies WebhookFailuresResponse,
        result.meta,
      );
    }
    if (url === "/platform/error-logs" && body.meta) {
      return rtkDataResult(
        {
          rows: body.data as ErrorLog[],
          meta: body.meta,
        } satisfies PlatformErrorLogsResponse,
        result.meta,
      );
    }
    if (url === "/platform/landing-demo-requests" && body.meta) {
      return rtkDataResult(
        {
          rows: (body.data as LandingDemoRequest[]).map((row) => withEntityId(row)),
          meta: body.meta,
        } satisfies LandingDemoRequestListResponse,
        result.meta,
      );
    }
    if (url === "/platform/audit-logs") {
      const rows = (Array.isArray(body.data) ? body.data : []) as AuditLog[];
      const limit = Number((args.params as { limit?: number })?.limit) || 20;
      return rtkDataResult(
        {
          items: rows,
          page: auditPageFromMeta(body.meta, limit),
        } satisfies PlatformAuditLogsResult,
        result.meta,
      );
    }
    return rtkDataResult(body.data, result.meta);
  }
  return rtkDataResult(result.data, result.meta);
};

export const platformApi = createApi({
  reducerPath: "platformApi", baseQuery, tagTypes: ["PlatformDashboard", "PlatformTenant", "PlatformTenantList", "PlatformPlan", "PlatformTemplate", "PlatformInvoice", "PlatformOps", "PlatformDigitalMetals", "PlatformDemoTemplate", "PlatformDemoTemplateList", "PlatformDemoInstance", "PlatformDemoInstanceList", "PlatformLandingDemoRequest", "PlatformLandingDemoRequestList"],
  endpoints: (builder) => ({
    platformLogin: builder.mutation<any, { email: string; password: string }>({ query: (body) => ({ url: "/platform/auth/login", method: "POST", body, mockKey: "login" }) }),
    refreshPlatformToken: builder.mutation<any, { refreshToken: string }>({ query: (body) => ({ url: "/platform/auth/refresh", method: "POST", body, mockKey: "refresh" }) }),
    platformLogout: builder.mutation<any, { refreshToken?: string }>({ query: (body) => ({ url: "/platform/auth/logout", method: "POST", body, mockKey: "logout" }) }),
    getPlatformDashboard: builder.query<PlatformDashboardSummary, void>({ query: () => ({ url: "/platform/dashboard/summary", mockKey: "dashboardSummary" }), providesTags: ["PlatformDashboard"] }),
    getPlatformChart: builder.query<any, string>({ query: (chartKey) => ({ url: `/platform/dashboard/charts/${chartKey}`, mockKey: "dashboardChart", mockParams: { chartKey } }) }),
    getPlatformPlans: builder.query<PlatformPlan[], void>({
      query: () => ({ url: "/platform/subscription-plans", mockKey: "plans" }),
      transformResponse: (response: unknown) =>
        (Array.isArray(response) ? response : []).map((plan) => ({
          ...(plan as PlatformPlan),
          tenantCount: (plan as PlatformPlan).tenantCount ?? 0,
          version: (plan as PlatformPlan).version ?? 1,
          supportedBillingCycles: (plan as PlatformPlan).supportedBillingCycles ?? ["MONTHLY", "ANNUAL"],
          displayFeatures: (plan as PlatformPlan).displayFeatures ?? [],
          monthlyPrice: (plan as PlatformPlan).monthlyPrice ?? { amountPaise: 0, amountDisplay: "—" },
          yearlyPrice: (plan as PlatformPlan).yearlyPrice ?? { amountPaise: 0, amountDisplay: "—" },
        })),
      providesTags: ["PlatformPlan"],
    }),
    getPlatformPlan: builder.query<PlatformPlan, string>({ query: (planId) => ({ url: `/platform/subscription-plans/${planId}`, mockKey: "plan", mockParams: { planId } }), providesTags: ["PlatformPlan"] }),
    savePlatformPlan: builder.mutation<PlatformPlan, { planId?: string; body: Record<string, unknown> }>({ query: ({ planId, body }) => ({ url: planId ? `/platform/subscription-plans/${planId}` : "/platform/subscription-plans", method: planId ? "PATCH" : "POST", body, mockKey: "savePlan", mockParams: { planId } }), invalidatesTags: ["PlatformPlan"] }),
    deprecatePlatformPlan: builder.mutation<PlatformPlan, string>({ query: (planId) => ({ url: `/platform/subscription-plans/${planId}/deprecate`, method: "POST", mockKey: "deprecatePlan", mockParams: { planId } }), invalidatesTags: ["PlatformPlan"] }),
    getPlatformTenants: builder.query<PlatformTenantListResponse, { q?: string; status?: string; tier?: string; limit?: number }>({
      query: (params) => ({
        url: "/platform/tenants",
        params: { ...tenantListParams(params), ...(params.limit ? { limit: params.limit } : {}) },
        mockKey: "tenants",
        mockParams: params,
      }),
      transformResponse: (response: unknown) => normalizeTenantListPayload(response),
      providesTags: ["PlatformTenantList"],
    }),
    setPlatformTenantCustomBranding: builder.mutation<import("@/src/types/usage-reports").TenantCustomBrandingSummary, { tenantId: string; enabled: boolean }>({
      query: ({ tenantId, enabled }) => ({ url: `/platform/tenants/${tenantId}/custom-branding`, method: "PUT", body: { enabled }, mockKey: "setCustomBranding", mockParams: { tenantId, enabled } }),
      invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }],
    }),
    getPlatformTenantLegalPages: builder.query<import("@/src/types/legal-pages").PlatformLegalPages, string>({
      query: (tenantId) => ({ url: `/platform/tenants/${tenantId}/legal-pages`, mockKey: "tenantLegalPages", mockParams: { tenantId } }),
      providesTags: (_r, _e, tenantId) => [{ type: "PlatformTenant", id: `${tenantId}:legal` }],
    }),
    savePlatformTenantLegalPages: builder.mutation<import("@/src/types/legal-pages").PlatformLegalPages, import("@/src/types/legal-pages").PlatformLegalPagesInput>({
      query: ({ tenantId, ...body }) => ({ url: `/platform/tenants/${tenantId}/legal-pages`, method: "PUT", body, mockKey: "saveTenantLegalPages", mockParams: { tenantId } }),
      async onQueryStarted({ tenantId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(platformApi.util.upsertQueryData("getPlatformTenantLegalPages", tenantId, data));
        } catch {
          /* error toast shown by the caller */
        }
      },
    }),
    getPlatformOnlinePayments: builder.query<PlatformOnlinePayments, { from?: string; to?: string } | void>({
      query: (params) => ({ url: "/platform/reports/online-payments", params: params ?? {}, mockKey: "platformOnlinePayments" }),
      providesTags: ["PlatformDashboard"],
    }),
    getPlatformOtpUsage: builder.query<PlatformOtpUsage, { from?: string; to?: string } | void>({
      query: (params) => ({ url: "/platform/reports/otp-usage", params: params ?? {}, mockKey: "platformOtpUsage" }),
      providesTags: ["PlatformDashboard"],
    }),
    getPlatformTenantOnlinePayments: builder.query<OnlinePaymentsSummary, { tenantId: string; from?: string; to?: string }>({
      query: ({ tenantId, ...params }) => ({ url: `/platform/tenants/${tenantId}/online-payments`, params, mockKey: "platformTenantOnlinePayments", mockParams: { tenantId } }),
      providesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }],
    }),
    getPlatformTenantOtpUsage: builder.query<OtpUsage, { tenantId: string; from?: string; to?: string }>({
      query: ({ tenantId, ...params }) => ({ url: `/platform/tenants/${tenantId}/otp-usage`, params, mockKey: "platformTenantOtpUsage", mockParams: { tenantId } }),
      providesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }],
    }),
    getPlatformTenantOtpEvents: builder.query<OtpEventsPage, { tenantId: string; mobile?: string; cursor?: string; limit?: number }>({
      query: ({ tenantId, ...params }) => ({ url: `/platform/tenants/${tenantId}/otp-usage/events`, params, mockKey: "platformTenantOtpEvents", mockParams: { tenantId, ...params } }),
      providesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }],
    }),
    getPlatformTenant: builder.query<PlatformTenantDetail, string>({
      query: (tenantId) => ({ url: `/platform/tenants/${tenantId}`, mockKey: "tenant", mockParams: { tenantId } }),
      transformResponse: (response: unknown) => normalizeTenantDetail((response ?? {}) as Record<string, unknown>),
      providesTags: (_r, _e, id) => [{ type: "PlatformTenant", id }],
    }),
    createPlatformTenant: builder.mutation<any, Record<string, unknown>>({ query: (body) => ({ url: "/platform/tenants", method: "POST", body, mockKey: "createTenant" }), invalidatesTags: ["PlatformTenantList", "PlatformDashboard"] }),
    updatePlatformTenant: builder.mutation<PlatformTenantDetail, { tenantId: string; body: Record<string, unknown> }>({ query: ({ tenantId, body }) => ({ url: `/platform/tenants/${tenantId}`, method: "PATCH", body, mockKey: "updateTenant", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }, "PlatformTenantList"] }),
    suspendPlatformTenant: builder.mutation<any, { tenantId: string; reason?: string; notifyOwner?: boolean }>({ query: ({ tenantId, ...body }) => ({ url: `/platform/tenants/${tenantId}/suspend`, method: "POST", body, mockKey: "suspendTenant", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }, "PlatformTenantList", "PlatformDashboard"] }),
    reactivatePlatformTenant: builder.mutation<any, string>({ query: (tenantId) => ({ url: `/platform/tenants/${tenantId}/reactivate`, method: "POST", mockKey: "reactivateTenant", mockParams: { tenantId } }), invalidatesTags: (_r, _e, id) => [{ type: "PlatformTenant", id }, "PlatformTenantList", "PlatformDashboard"] }),
    goLivePlatformTenant: builder.mutation<any, string>({ query: (tenantId) => ({ url: `/platform/tenants/${tenantId}/go-live`, method: "POST", mockKey: "goLive", mockParams: { tenantId } }), invalidatesTags: (_r, _e, id) => [{ type: "PlatformTenant", id }, "PlatformTenantList"] }),
    resetOwnerCredentials: builder.mutation<any, string>({ query: (tenantId) => ({ url: `/platform/tenants/${tenantId}/owner-credentials`, method: "POST", body: {}, mockKey: "ownerCredentials", mockParams: { tenantId } }) }),
    getPlatformUsage: builder.query<Record<string, any>, string>({ query: (tenantId) => ({ url: `/platform/tenants/${tenantId}/usage`, mockKey: "usage", mockParams: { tenantId } }), providesTags: (_r, _e, id) => [{ type: "PlatformTenant", id }] }),
    getPlatformFlags: builder.query<any, string>({ query: (tenantId) => ({ url: `/platform/tenants/${tenantId}/flags`, mockKey: "flags", mockParams: { tenantId } }), providesTags: (_r, _e, id) => [{ type: "PlatformTenant", id }] }),
    savePlatformFlags: builder.mutation<any, { tenantId: string; body: Record<string, unknown> }>({ query: ({ tenantId, body }) => ({ url: `/platform/tenants/${tenantId}/flags`, method: "PUT", body, mockKey: "saveFlags", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    pausePlatformDigitalMetals: builder.mutation<
      Record<string, unknown>,
      { tenantId: string; pause: boolean; reason?: string }
    >({
      query: ({ tenantId, pause, reason }) => ({
        url: `/platform/tenants/${tenantId}/digital-metals/pause`,
        method: "POST",
        body: { pause, ...(reason ? { reason } : {}) },
        mockKey: "pauseDigitalMetals",
        mockParams: { tenantId },
      }),
      invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }, "PlatformDigitalMetals"],
    }),
    setPlayStoreReviewOtp: builder.mutation<
      { playStoreReviewOtpEnabled: boolean; reviewOtpCode: string | null; version: number },
      { tenantId: string; enabled: boolean }
    >({
      query: ({ tenantId, enabled }) => ({
        url: `/platform/tenants/${tenantId}/playstore-review-otp`,
        method: "POST",
        body: { enabled },
        mockKey: "playStoreReviewOtp",
        mockParams: { tenantId },
      }),
      invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }],
    }),
    setPlatformGoldLease: builder.mutation<
      { tenantId: string; goldLease: boolean; version: number },
      { tenantId: string; enabled: boolean }
    >({
      query: ({ tenantId, enabled }) => ({
        url: `/platform/tenants/${tenantId}/gold-lease`,
        method: "POST",
        body: { enabled },
        mockKey: "setGoldLease",
        mockParams: { tenantId },
      }),
      invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }],
    }),
    setPlatformProductModules: builder.mutation<
      Record<string, unknown>,
      { tenantId: string; body: Record<string, boolean> }
    >({
      query: ({ tenantId, body }) => ({
        url: `/platform/tenants/${tenantId}/product-modules`,
        method: "POST",
        body,
        mockKey: "productModules",
        mockParams: { tenantId },
      }),
      invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }],
    }),
    getPlatformDigitalMetalsStatus: builder.query<Record<string, unknown>, string>({
      query: (tenantId) => ({
        url: `/platform/tenants/${tenantId}/digital-metals`,
        mockKey: "digitalMetalsStatus",
        mockParams: { tenantId },
      }),
      providesTags: (_r, _e, id) => [{ type: "PlatformDigitalMetals", id }],
    }),
    approvePlatformDigitalMetalsTax: builder.mutation<
      Record<string, unknown>,
      { tenantId: string; approve: boolean }
    >({
      query: ({ tenantId, approve }) => ({
        url: `/platform/tenants/${tenantId}/digital-metals/tax-profile/approve`,
        method: "POST",
        body: { approve },
        mockKey: "digitalMetalsTaxApprove",
        mockParams: { tenantId },
      }),
      invalidatesTags: (_r, _e, a) => [{ type: "PlatformDigitalMetals", id: a.tenantId }],
    }),
    publishPlatformDigitalMetalsTerms: builder.mutation<
      Record<string, unknown>,
      { tenantId: string; termsVersion: string; contentSnapshot: string; contentRef?: string }
    >({
      query: ({ tenantId, termsVersion, contentSnapshot, contentRef }) => ({
        url: `/platform/tenants/${tenantId}/digital-metals/terms/publish`,
        method: "POST",
        body: { termsVersion, contentSnapshot, ...(contentRef ? { contentRef } : {}) },
        mockKey: "digitalMetalsTermsPublish",
        mockParams: { tenantId },
      }),
      invalidatesTags: (_r, _e, a) => [{ type: "PlatformDigitalMetals", id: a.tenantId }],
    }),
    savePaymentIntegration: builder.mutation<any, { tenantId: string; body: Record<string, unknown> }>({ query: ({ tenantId, body }) => ({ url: `/platform/tenants/${tenantId}/integrations/payment-gateway`, method: "PUT", body, mockKey: "saveGateway", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    verifyPaymentIntegration: builder.mutation<any, string>({ query: (tenantId) => ({ url: `/platform/tenants/${tenantId}/integrations/payment-gateway/verify`, method: "POST", mockKey: "verifyGateway", mockParams: { tenantId } }), invalidatesTags: (_r, _e, id) => [{ type: "PlatformTenant", id }] }),
    saveBranchPaymentAccount: builder.mutation<BranchPaymentAccount, { tenantId: string; branchId: string; body: Record<string, unknown> }>({ query: ({ tenantId, branchId, body }) => ({ url: `/platform/tenants/${tenantId}/integrations/payment-gateway/branches/${branchId}`, method: "PUT", body, mockKey: "saveBranchGateway", mockParams: { tenantId, branchId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    verifyBranchPaymentAccount: builder.mutation<BranchPaymentAccount, { tenantId: string; branchId: string }>({ query: ({ tenantId, branchId }) => ({ url: `/platform/tenants/${tenantId}/integrations/payment-gateway/branches/${branchId}/verify`, method: "POST", body: {}, mockKey: "verifyBranchGateway", mockParams: { tenantId, branchId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    setBranchPaymentAccountActive: builder.mutation<BranchPaymentAccount, { tenantId: string; branchId: string; active: boolean }>({ query: ({ tenantId, branchId, active }) => ({ url: `/platform/tenants/${tenantId}/integrations/payment-gateway/branches/${branchId}`, method: "PATCH", body: { active }, mockKey: "setBranchGatewayActive", mockParams: { tenantId, branchId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    saveMessageCentralIntegration: builder.mutation<any, { tenantId: string; body: Record<string, unknown> }>({ query: ({ tenantId, body }) => ({ url: `/platform/tenants/${tenantId}/integrations/message-central`, method: "PUT", body, mockKey: "saveMessageCentral", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    verifyMessageCentralIntegration: builder.mutation<any, { tenantId: string; testMobile?: string }>({ query: ({ tenantId, testMobile }) => ({ url: `/platform/tenants/${tenantId}/integrations/message-central/verify`, method: "POST", body: testMobile ? { testMobile } : {}, mockKey: "verifyMessageCentral", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    changeTenantPlan: builder.mutation<any, { tenantId: string; body: Record<string, unknown> }>({ query: ({ tenantId, body }) => ({ url: `/platform/tenants/${tenantId}/subscription/change-plan`, method: "POST", body, mockKey: "changePlan", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    updateTenantLimits: builder.mutation<any, { tenantId: string; body: Record<string, unknown> }>({ query: ({ tenantId, body }) => ({ url: `/platform/tenants/${tenantId}/subscription/limits`, method: "PATCH", body, mockKey: "updateLimits", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    extendTenantSubscription: builder.mutation<any, { tenantId: string; body: Record<string, unknown> }>({ query: ({ tenantId, body }) => ({ url: `/platform/tenants/${tenantId}/subscription/extend`, method: "POST", body, mockKey: "extendSubscription", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    cancelTenantSubscription: builder.mutation<any, { tenantId: string; reason?: string }>({ query: ({ tenantId, reason }) => ({ url: `/platform/tenants/${tenantId}/subscription/cancel`, method: "POST", body: { reason }, mockKey: "cancelSubscription", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformTenant", id: a.tenantId }] }),
    getTenantInvoices: builder.query<PlatformInvoice[], string>({ query: (tenantId) => ({ url: `/platform/tenants/${tenantId}/invoices`, mockKey: "invoices", mockParams: { tenantId } }), providesTags: (_r, _e, id) => [{ type: "PlatformInvoice", id }] }),
    createTenantInvoice: builder.mutation<PlatformInvoice, { tenantId: string; body: Record<string, unknown> }>({ query: ({ tenantId, body }) => ({ url: `/platform/tenants/${tenantId}/invoices`, method: "POST", body, mockKey: "createInvoice", mockParams: { tenantId } }), invalidatesTags: (_r, _e, a) => [{ type: "PlatformInvoice", id: a.tenantId }] }),
    markPlatformInvoicePaid: builder.mutation<PlatformInvoice, string>({ query: (invoiceId) => ({ url: `/platform/invoices/${invoiceId}/mark-paid`, method: "POST", body: {}, mockKey: "markInvoicePaid", mockParams: { invoiceId } }), invalidatesTags: ["PlatformInvoice"] }),
    getPlatformAuditLogs: builder.query<
      PlatformAuditLogsResult,
      {
        tenantId?: string;
        action?: string;
        entityType?: string;
        from?: string;
        to?: string;
        cursor?: string;
        limit?: number;
      }
    >({
      query: (params) => ({
        url: "/platform/audit-logs",
        params,
        mockKey: "auditLogs",
        mockParams: params,
      }),
      transformResponse: (response: unknown) => {
        if (
          response &&
          typeof response === "object" &&
          "items" in response &&
          "page" in response
        ) {
          return response as PlatformAuditLogsResult;
        }
        const rows = Array.isArray(response) ? response : [];
        return { items: rows as AuditLog[], page: emptyPageMeta(rows.length || 20) };
      },
      providesTags: ["PlatformOps"],
    }),
    getWebhookFailures: builder.query<WebhookFailuresResponse, { provider?: string; cursor?: string; limit?: number }>({
      query: (params) => ({
        url: "/platform/webhook-failures",
        params: webhookFailureParams(params),
        mockKey: "webhookFailures",
        mockParams: params,
      }),
      transformResponse: (response: WebhookFailuresResponse | WebhookFailure[]) => {
        if (response && typeof response === "object" && "rows" in response) return response;
        const rows = Array.isArray(response) ? response : [];
        return { rows, meta: { total: rows.length, hasMore: false, limit: rows.length, nextCursor: null } };
      },
      providesTags: ["PlatformOps"],
    }),
    getPlatformLivenessHealth: builder.query<PlatformLivenessHealth, void>({
      async queryFn() {
        if (env.useMocks) {
          return { data: { status: "ok", timestamp: new Date().toISOString() } };
        }
        try {
          const res = await fetch(`${apiOrigin()}/health`, { headers: { Accept: "application/json" } });
          const json = (await res.json()) as { data?: PlatformLivenessHealth };
          if (!res.ok || !json.data) {
            return { error: { status: res.status, data: json } as FetchBaseQueryError };
          }
          return { data: json.data };
        } catch (err) {
          return { error: { status: "FETCH_ERROR", error: String(err) } as FetchBaseQueryError };
        }
      },
      providesTags: ["PlatformOps"],
    }),
    getPlatformServerStatus: builder.query<PlatformServerStatus, { lines?: number } | void>({
      query: (params) => ({
        url: "/platform/server-status",
        params: { lines: params && "lines" in params && params.lines ? params.lines : 80 },
        mockKey: "serverStatus",
      }),
      providesTags: ["PlatformOps"],
    }),
    getPlatformReadinessHealth: builder.query<PlatformReadinessHealth, void>({
      async queryFn() {
        if (env.useMocks) {
          return { data: { ok: true, database: "ready", queue: "ready", workers: "ready" } };
        }
        try {
          const res = await fetch(`${apiOrigin()}/health/ready`, { headers: { Accept: "application/json" } });
          const json = (await res.json()) as { success?: boolean; data?: { database?: string; queue?: string; workers?: string } };
          const database = json.data?.database ?? "unavailable";
          const queue = json.data?.queue ?? "unavailable";
          const workers = json.data?.workers ?? "unavailable";
          return { data: { ok: res.ok && Boolean(json.success), database, queue, workers } };
        } catch {
          return { data: { ok: false, database: "unavailable", queue: "unavailable", workers: "unavailable" } };
        }
      },
      providesTags: ["PlatformOps"],
    }),
    retryWebhookFailure: builder.mutation<any, string>({ query: (id) => ({ url: `/platform/webhook-failures/${id}/retry`, method: "POST", mockKey: "retryWebhook", mockParams: { id } }), invalidatesTags: ["PlatformOps"] }),
    getPlatformErrorLogs: builder.query<PlatformErrorLogsResponse, { tenantId?: string; traceId?: string; limit?: number }>({
      query: (params) => ({
        url: "/platform/error-logs",
        params: {
          limit: params.limit ?? 500,
          ...(params.tenantId?.trim() ? { tenantId: params.tenantId.trim() } : {}),
          ...(params.traceId?.trim() ? { traceId: params.traceId.trim() } : {}),
        },
        mockKey: "errorLogs",
        mockParams: params,
      }),
      transformResponse: (response: PlatformErrorLogsResponse | ErrorLog[]) => {
        if (response && typeof response === "object" && "rows" in response) return response;
        const rows = Array.isArray(response) ? response : [];
        return { rows, meta: { total: rows.length, limit: rows.length } };
      },
      providesTags: ["PlatformOps"],
    }),

    // --- Demo Builder: template registration/publication, demo instance lifecycle ---
    registerDemoTemplate: builder.mutation<RegisterDemoTemplateResult, { name: string; approvedSourceTenantId: string }>({
      query: (body) => ({ url: "/platform/demo/templates", method: "POST", body, mockKey: "registerDemoTemplate" }),
      transformResponse: (response: unknown) => {
        const raw = (response ?? {}) as RegisterDemoTemplateResult & { template?: Record<string, unknown> };
        return { ...raw, template: withEntityId(raw.template as DemoTemplate) };
      },
      invalidatesTags: ["PlatformDemoTemplateList"],
    }),
    getDemoTemplates: builder.query<DemoTemplate[], void>({
      query: () => ({ url: "/platform/demo/templates", mockKey: "demoTemplates" }),
      transformResponse: (response: unknown) =>
        (Array.isArray(response) ? response : []).map((row) => withEntityId(row as DemoTemplate)),
      providesTags: ["PlatformDemoTemplateList"],
    }),
    getDemoTemplate: builder.query<DemoTemplate, string>({
      query: (templateId) => ({ url: `/platform/demo/templates/${templateId}`, mockKey: "demoTemplate", mockParams: { templateId } }),
      transformResponse: (response: unknown) => withEntityId(response as DemoTemplate),
      providesTags: (_r, _e, id) => [{ type: "PlatformDemoTemplate", id }],
    }),
    getDemoTemplateVersions: builder.query<DemoTemplateVersion[], string>({
      query: (templateId) => ({
        url: `/platform/demo/templates/${templateId}/versions`,
        mockKey: "demoTemplateVersions",
        mockParams: { templateId },
      }),
      transformResponse: (response: unknown) =>
        (Array.isArray(response) ? response : []).map((row) => withEntityId(row as DemoTemplateVersion)),
      providesTags: (_r, _e, templateId) => [{ type: "PlatformDemoTemplate", id: templateId }],
    }),
    publishDemoTemplateVersion: builder.mutation<DemoTemplateVersion, string>({
      query: (templateId) => ({
        url: `/platform/demo/templates/${templateId}/publish`,
        method: "POST",
        body: {},
        mockKey: "publishDemoTemplateVersion",
        mockParams: { templateId },
      }),
      transformResponse: (response: unknown) => withEntityId(response as DemoTemplateVersion),
      invalidatesTags: (_r, _e, templateId) => [
        { type: "PlatformDemoTemplate", id: templateId },
        "PlatformDemoTemplateList",
      ],
    }),
    createDemoInstance: builder.mutation<CreateDemoInstanceResult, Record<string, unknown>>({
      query: (body) => ({ url: "/platform/demo/instances", method: "POST", body, mockKey: "createDemoInstance" }),
      transformResponse: (response: unknown) => {
        const raw = (response ?? {}) as CreateDemoInstanceResult & { instance?: Record<string, unknown> };
        return { ...raw, instance: withEntityId(raw.instance as DemoInstance) };
      },
      invalidatesTags: ["PlatformDemoInstanceList"],
    }),
    presignDemoLogoUpload: builder.mutation<
      {
        uploadId: string;
        uploadUrl: string;
        method: string;
        headers: Record<string, string>;
        expiresAt?: string;
        completeUrl?: string;
      },
      { purpose: string; fileName: string; contentType: string; sizeBytes: number }
    >({
      query: (body) => ({
        url: "/platform/demo/uploads/presign",
        method: "POST",
        body,
        mockKey: "presignDemoLogoUpload",
      }),
    }),
    completeDemoLogoUpload: builder.mutation<
      { uploadId: string; status: string; viewUrl?: string },
      string
    >({
      query: (uploadId) => ({
        url: `/platform/demo/uploads/${uploadId}/complete`,
        method: "POST",
        body: {},
        mockKey: "completeDemoLogoUpload",
        mockParams: { uploadId },
      }),
    }),
    getDemoInstances: builder.query<DemoInstanceListResponse, { status?: string; cursor?: string; limit?: number } | void>({
      query: (params) => ({
        url: "/platform/demo/instances",
        params: params ?? undefined,
        mockKey: "demoInstances",
        mockParams: params ?? {},
      }),
      transformResponse: (response: unknown) => {
        if (response && typeof response === "object" && "rows" in (response as Record<string, unknown>)) {
          const payload = response as DemoInstanceListResponse;
          return { ...payload, rows: (payload.rows ?? []).map((row) => withEntityId(row)) };
        }
        const rows = Array.isArray(response) ? (response as DemoInstance[]) : [];
        return { rows: rows.map((row) => withEntityId(row)), meta: { total: rows.length } };
      },
      providesTags: ["PlatformDemoInstanceList"],
    }),
    getDemoInstance: builder.query<DemoInstance, string>({
      query: (instanceId) => ({ url: `/platform/demo/instances/${instanceId}`, mockKey: "demoInstance", mockParams: { instanceId } }),
      transformResponse: (response: unknown) => withEntityId(response as DemoInstance),
      providesTags: (_r, _e, id) => [{ type: "PlatformDemoInstance", id }],
    }),
    updateDemoInstance: builder.mutation<DemoInstance, { instanceId: string; body: Record<string, unknown> }>({
      query: ({ instanceId, body }) => ({
        url: `/platform/demo/instances/${instanceId}`,
        method: "PATCH",
        body,
        mockKey: "updateDemoInstance",
        mockParams: { instanceId },
      }),
      transformResponse: (response: unknown) => withEntityId(response as DemoInstance),
      invalidatesTags: (_r, _e, a) => [{ type: "PlatformDemoInstance", id: a.instanceId }, "PlatformDemoInstanceList"],
    }),
    rotateDemoInstanceLink: builder.mutation<RotateDemoLinkResult, string>({
      query: (instanceId) => ({
        url: `/platform/demo/instances/${instanceId}/rotate-link`,
        method: "POST",
        body: {},
        mockKey: "rotateDemoLink",
        mockParams: { instanceId },
      }),
      transformResponse: (response: unknown) => {
        const raw = (response ?? {}) as RotateDemoLinkResult & { instance?: Record<string, unknown> };
        return { ...raw, instance: withEntityId(raw.instance as DemoInstance) };
      },
      invalidatesTags: (_r, _e, id) => [{ type: "PlatformDemoInstance", id }],
    }),
    copyDemoInstanceLink: builder.mutation<CopyDemoLinkResult, string>({
      query: (instanceId) => ({
        url: `/platform/demo/instances/${instanceId}/link`,
        method: "GET",
        mockKey: "copyDemoLink",
        mockParams: { instanceId },
      }),
    }),
    disableDemoInstance: builder.mutation<DemoInstance, string>({
      query: (instanceId) => ({
        url: `/platform/demo/instances/${instanceId}/disable`,
        method: "POST",
        body: {},
        mockKey: "disableDemoInstance",
        mockParams: { instanceId },
      }),
      transformResponse: (response: unknown) => withEntityId(response as DemoInstance),
      invalidatesTags: (_r, _e, id) => [{ type: "PlatformDemoInstance", id }, "PlatformDemoInstanceList"],
    }),
    reactivateDemoInstance: builder.mutation<DemoInstance, string>({
      query: (instanceId) => ({
        url: `/platform/demo/instances/${instanceId}/reactivate`,
        method: "POST",
        body: {},
        mockKey: "reactivateDemoInstance",
        mockParams: { instanceId },
      }),
      transformResponse: (response: unknown) => withEntityId(response as DemoInstance),
      invalidatesTags: (_r, _e, id) => [{ type: "PlatformDemoInstance", id }, "PlatformDemoInstanceList"],
    }),
    getLandingDemoRequests: builder.query<
      LandingDemoRequestListResponse,
      { status?: string; demoSent?: string; limit?: number; offset?: number } | void
    >({
      query: (params) => ({
        url: "/platform/landing-demo-requests",
        params: params ?? undefined,
        mockKey: "landingDemoRequests",
        mockParams: params ?? {},
      }),
      transformResponse: (response: unknown) => {
        const payload = response as LandingDemoRequestListResponse;
        return {
          rows: (payload?.rows ?? []).map((row) => withEntityId(row)),
          meta: payload?.meta ?? { total: 0 },
        };
      },
      providesTags: ["PlatformLandingDemoRequestList"],
    }),
    getLandingDemoRequest: builder.query<LandingDemoRequest, string>({
      query: (requestId) => ({ url: `/platform/landing-demo-requests/${requestId}`, mockKey: "landingDemoRequest", mockParams: { requestId } }),
      transformResponse: (response: unknown) => withEntityId(response as LandingDemoRequest),
      providesTags: (_r, _e, id) => [{ type: "PlatformLandingDemoRequest", id }],
    }),
    patchLandingDemoRequest: builder.mutation<
      LandingDemoRequest,
      { requestId: string; body: { status?: string; notes?: string; demoSent: boolean } }
    >({
      query: ({ requestId, body }) => ({
        url: `/platform/landing-demo-requests/${requestId}`,
        method: "PATCH",
        body,
        mockKey: "patchLandingDemoRequest",
        mockParams: { requestId },
      }),
      transformResponse: (response: unknown) => withEntityId(response as LandingDemoRequest),
      invalidatesTags: (_r, _e, a) => [
        { type: "PlatformLandingDemoRequest", id: a.requestId },
        "PlatformLandingDemoRequestList",
      ],
    }),
    getLandingDemoShareLink: builder.query<LandingDemoShareLink, string>({
      query: (requestId) => ({
        url: `/platform/landing-demo-requests/${requestId}/share-link`,
        mockKey: "landingDemoShareLink",
        mockParams: { requestId },
      }),
    }),
    retryLandingDemoProvision: builder.mutation<LandingDemoRequest, string>({
      query: (requestId) => ({
        url: `/platform/landing-demo-requests/${requestId}/retry-provision`,
        method: "POST",
        body: {},
        mockKey: "retryLandingDemoProvision",
        mockParams: { requestId },
      }),
      transformResponse: (response: unknown) => withEntityId(response as LandingDemoRequest),
      invalidatesTags: (_r, _e, id) => [
        { type: "PlatformLandingDemoRequest", id },
        "PlatformLandingDemoRequestList",
      ],
    }),
  }),
});

export const { usePlatformLoginMutation, usePlatformLogoutMutation, useGetPlatformDashboardQuery, useGetPlatformChartQuery, useGetPlatformPlansQuery, useGetPlatformPlanQuery, useSavePlatformPlanMutation, useDeprecatePlatformPlanMutation, useGetPlatformTenantsQuery, useGetPlatformTenantQuery, useGetPlatformOnlinePaymentsQuery, useGetPlatformOtpUsageQuery, useGetPlatformTenantOnlinePaymentsQuery, useGetPlatformTenantOtpUsageQuery, useGetPlatformTenantOtpEventsQuery, useSetPlatformTenantCustomBrandingMutation, useGetPlatformTenantLegalPagesQuery, useSavePlatformTenantLegalPagesMutation, useCreatePlatformTenantMutation, useUpdatePlatformTenantMutation, useSuspendPlatformTenantMutation, useReactivatePlatformTenantMutation, useGoLivePlatformTenantMutation, useResetOwnerCredentialsMutation, useGetPlatformUsageQuery, useGetPlatformFlagsQuery, useSavePlatformFlagsMutation, usePausePlatformDigitalMetalsMutation, useSetPlayStoreReviewOtpMutation, useSetPlatformProductModulesMutation, useSetPlatformGoldLeaseMutation, useGetPlatformDigitalMetalsStatusQuery, useApprovePlatformDigitalMetalsTaxMutation, usePublishPlatformDigitalMetalsTermsMutation, useSavePaymentIntegrationMutation, useVerifyPaymentIntegrationMutation, useSaveBranchPaymentAccountMutation, useVerifyBranchPaymentAccountMutation, useSetBranchPaymentAccountActiveMutation, useSaveMessageCentralIntegrationMutation, useVerifyMessageCentralIntegrationMutation, useChangeTenantPlanMutation, useUpdateTenantLimitsMutation, useExtendTenantSubscriptionMutation, useCancelTenantSubscriptionMutation, useGetTenantInvoicesQuery, useCreateTenantInvoiceMutation, useMarkPlatformInvoicePaidMutation, useGetPlatformAuditLogsQuery, useGetWebhookFailuresQuery, useLazyGetWebhookFailuresQuery, useRetryWebhookFailureMutation, useGetPlatformErrorLogsQuery, useGetPlatformLivenessHealthQuery, useGetPlatformReadinessHealthQuery, useGetPlatformServerStatusQuery, useRegisterDemoTemplateMutation, useGetDemoTemplatesQuery, useGetDemoTemplateQuery, useGetDemoTemplateVersionsQuery, usePublishDemoTemplateVersionMutation, useCreateDemoInstanceMutation, usePresignDemoLogoUploadMutation, useCompleteDemoLogoUploadMutation, useGetDemoInstancesQuery, useGetDemoInstanceQuery, useUpdateDemoInstanceMutation, useRotateDemoInstanceLinkMutation, useCopyDemoInstanceLinkMutation, useDisableDemoInstanceMutation, useReactivateDemoInstanceMutation, useGetLandingDemoRequestsQuery, useGetLandingDemoRequestQuery, usePatchLandingDemoRequestMutation, useLazyGetLandingDemoShareLinkQuery, useRetryLandingDemoProvisionMutation } = platformApi;
