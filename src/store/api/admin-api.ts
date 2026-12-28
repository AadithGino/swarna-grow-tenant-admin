import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type { DataBackupOverview, DataBackupRun, DataBackupSettings } from "@/src/types/data-backup";
import type { OnlinePaymentsSummary, OtpEventRow, OtpEventsPage, OtpUsage, StaffNotification, StaffNotificationsPage, TenantBrandingTheme } from "@/src/types/usage-reports";
import type {
  GoldLeaseAdminSummary,
  GoldLeaseCloseQuote,
  GoldLeaseCustomerOverview,
  GoldLeaseDetail,
  GoldLeaseLine,
  GoldLeaseQuote,
  GoldLeaseReturnDueRow,
  GoldLeaseReturnsDueMeta,
  GoldLeaseSettings,
  GoldLeaseSummary,
} from "@/src/lib/gold-lease";
import type {
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
} from "@reduxjs/toolkit/query";
import { env } from "@/src/config/env";
import {
  handleTenantUnauthorized,
  isUnauthorizedFetchError,
} from "@/src/lib/auth-logout";
import {
  authRefreshGuard,
  refreshAfterUnauthorized,
  retryAuthorizedRequest,
  shouldAttemptAuthRefresh,
  shouldForceAuthLogout,
} from "@/src/lib/auth-base-query-refresh";
import type { AppDispatch } from "@/src/store";
import {
  fetchAuthorizedBlob,
  fetchAuthorizedMaybeBlob,
} from "@/src/lib/download-api";
import { readContractResponseBody } from "@/src/lib/contract-response";
import { normalizeFetchBaseQueryError } from "@/src/lib/api-error";
import { newIdempotencyKey } from "@/src/lib/idempotency";
import type {
  CounterOrderOptions,
  CounterOrderQuote,
  CounterPaymentMode,
  CustomerDigitalMetalsSummary,
  CustomerEcommerceSummary,
  DigitalMetalsDashboardSummary,
  DmCounterQuote,
  DmMetal,
} from "@/src/lib/counter-trade-types";
import { ensureMutationJsonBody } from "@/src/lib/rtk-mutation-body";
import { rtkDataResult, rtkErrorResult } from "@/src/lib/rtk-query-result";
import type { FetchBaseQueryMeta } from "@reduxjs/toolkit/query";
import { businessTodayYmd } from "@/src/lib/list-date-range";
import { mockRequest } from "@/src/mocks/mock-server";
import type {
  AutoRatePutBody,
  AutoRateSectionKey,
  AutoRatesState,
  DigitalMetalsAutoRatePutBody,
} from "@/src/types/auto-rates";
import type {
  CashHandover,
  CashHandoverDetail,
  Customer,
  CustomerNomineeDetail,
  Enrollment,
  GoldRate,
  Grievance,
  MessageLog,
  PayableQuote,
  Payment,
  PortalAlert,
  RedemptionRecord,
  SchemePlan,
  SettlementPreview,
  SettlementPreviewType,
  GlobalSearchResult,
} from "@/src/types/domain";
import {
  adaptCustomer,
  adaptCustomerList,
  contractPayload,
  contractMeta,
  contractPage,
  adaptDashboard,
  adaptDashboardChart,
  adaptEnrollment,
  adaptEnrollments,
  adaptGlobalSearch,
  adaptGoldHistory,
  adaptListBundle,
  adaptCashOverview,
  adaptCashStaffBalances,
  adaptCashHandovers,
  adaptCashHandoverDetail,
  adaptCashReport,
  adaptAdminReport,
  adaptPayableRange,
  adaptPaymentList,
  adaptPayments,
  adaptSchemeLedgerList,
  type SchemeLedgerRow,
  adaptDueList,
  adaptRedemptions,
  adaptEnrolValidation,
  adaptPlans,
  adaptPlanDetail,
  adaptPlanMutationResponse,
  adaptPlanStats,
  adaptStaffList,
  adaptStaffDetail,
  adaptStaffPerformanceSummary,
  adaptStaffPerformanceSection,
  adaptBranchDetail,
  adaptBranchList,
  adaptSettingsBranding,
  adaptSettingsOperations,
  adaptSettingsProfile,
  adaptSubscription,
  adaptSubscriptionInvoices,
  adaptGrievanceList,
  adaptGrievanceDetail,
  adaptCustomerResourceList,
  adaptPortalAlerts,
  adaptCustomerAnalytics,
  adaptEnrollmentAnalytics,
  adaptAuditEvents,
  adaptRedemptionDetail,
  adaptRedemptionRecord,
  adaptSettlementPreview,
  fromPaise,
  type RedemptionDetailView,
} from "./contract-adapters";

export type ListQueryParams = {
  planId?: string;
  collectionFrequency?: string;
  bonusStatus?: string;
  cursor?: string;
  limit?: number;
  branchId?: string;
};

export type DateRangeQueryParams = {
  from?: string;
  to?: string;
  period?: string;
  preset?: string;
};

type ApiArgs = FetchArgs & { mockKey: string };

type ApiRootState = {
  ui?: { branchId?: string };
  session?: { session?: { user?: { role?: string } } };
};

function injectActingBranch(args: ApiArgs, getState: () => unknown): ApiArgs {
  const url = String(args.url ?? "");
  const params = {
    ...((args.params as Record<string, unknown> | undefined) ?? {}),
  };

  // Reports declare branch scope explicitly; never inherit the global showroom picker.
  if (url.includes("/admin/reports/")) {
    if (params.branchId == null || String(params.branchId).trim() === "") {
      params.branchId = "ALL";
    }
    return { ...args, params };
  }

  const state = getState() as ApiRootState;
  const branch = state.ui?.branchId;
  if (!branch || branch === "ALL") return args;
  const method = (args.method ?? "GET").toUpperCase();
  if (method !== "GET") return args;

  if (params.branchId != null && String(params.branchId).trim() !== "") {
    return args;
  }
  params.branchId = branch;

  const headers = new Headers(args.headers as HeadersInit | undefined);
  if (state.session?.session?.user?.role === "TENANT_OWNER") {
    headers.set("X-Acting-Branch-Id", branch);
  }

  return { ...args, params, headers };
}

function mapReportKeyToExportType(reportKey: string): string {
  const map: Record<string, string> = {
    COLLECTION: "COLLECTION",
    OUTSTANDING: "OUTSTANDING",
    DEFAULTER: "DEFAULTER",
    GOLD_ACCRUAL: "GOLD_ACCRUAL",
    STAFF_PERFORMANCE: "STAFF_PERFORMANCE",
    SCHEME_REGISTER: "SCHEME",
    CUSTOMER_LEDGER: "CUSTOMER",
    CUSTOMER_PERFORMANCE: "CUSTOMER",
    MATURITY_REDEMPTION: "MATURITY",
    ENROLMENT: "SCHEME",
    DUE: "DUE",
    OVERDUE: "OVERDUE",
    MATURITY: "MATURITY",
    CUSTOMER: "CUSTOMER",
    SCHEME: "SCHEME",
    AUDIT: "AUDIT",
    ECOMMERCE_SALES: "ECOMMERCE_SALES",
    ECOMMERCE_ORDERS_FULFILMENT: "ECOMMERCE_ORDERS_FULFILMENT",
    ECOMMERCE_PRODUCTS: "ECOMMERCE_PRODUCTS",
    DIGITAL_METALS_TRADING: "DIGITAL_METALS_TRADING",
    DIGITAL_METALS_ORDERS: "DIGITAL_METALS_ORDERS",
    DIGITAL_METALS_HOLDINGS: "DIGITAL_METALS_HOLDINGS",
    DIGITAL_METALS_REDEMPTION: "DIGITAL_METALS_REDEMPTION",
  };
  return map[reportKey] ?? "COLLECTION";
}

export type NormalizedExportJob = {
  exportId: string;
  status: string;
  downloadUrl?: string;
  statusUrl?: string;
};

function resolveExportDownloadUrl(
  exportId: string,
  rawUrl: unknown,
): string | undefined {
  if (typeof rawUrl === "string" && rawUrl.trim() && rawUrl !== "#") {
    if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
      return rawUrl;
    }
    const base = env.apiBaseUrl.replace(/\/$/, "");
    if (rawUrl.startsWith("/api/v1")) {
      const origin = base.replace(/\/api\/v1$/, "");
      return `${origin}${rawUrl}`;
    }
    if (rawUrl.startsWith("/")) return `${base}${rawUrl}`;
    return rawUrl;
  }
  if (!exportId) return undefined;
  return `${env.apiBaseUrl.replace(/\/$/, "")}/admin/exports/${exportId}/file`;
}

export function normalizeExportJob(raw: unknown): NormalizedExportJob {
  const data = contractPayload(raw) as Record<string, unknown> | null;
  if (!data || typeof data !== "object") {
    return { exportId: "", status: "UNKNOWN" };
  }
  const exportId = String(data.exportId ?? data._id ?? data.id ?? "");
  const status = String(data.status ?? "QUEUED");
  const downloadUrl =
    status === "READY"
      ? resolveExportDownloadUrl(exportId, data.downloadUrl ?? data.url)
      : undefined;
  const statusUrl =
    typeof data.statusUrl === "string" ? data.statusUrl : undefined;
  return { exportId, status, downloadUrl, statusUrl };
}

function withIdempotencyHeader(args: ApiArgs): ApiArgs {
  const method = (args.method ?? "GET").toUpperCase();
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return args;
  const headers = new Headers(args.headers as HeadersInit | undefined);
  if (!headers.has("X-Idempotency-Key")) {
    headers.set("X-Idempotency-Key", newIdempotencyKey());
  }
  return ensureMutationJsonBody({ ...args, headers });
}

const rawBaseQuery = fetchBaseQuery({
  baseUrl: env.apiBaseUrl,
  responseHandler: readContractResponseBody,
  prepareHeaders: (headers, { getState }) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("swarnagrow.accessToken");
      if (token) headers.set("Authorization", `Bearer ${token}`);
      const storedBranch = localStorage.getItem("swarnagrow.actingBranch");
      const state = getState() as ApiRootState;
      const branch = state.ui?.branchId ?? storedBranch;
      if (
        branch &&
        branch !== "ALL" &&
        state.session?.session?.user?.role === "TENANT_OWNER"
      ) {
        headers.set("X-Acting-Branch-Id", branch);
      }
    }
    headers.set("Accept", "application/json");
    return headers;
  },
});

type AppBaseQueryExtra = { _authRetry?: boolean };

function unwrapContractEnvelope(result: {
  data?: unknown;
  error?: FetchBaseQueryError;
  meta?: unknown;
}):
  | { data: unknown; error?: undefined; meta?: unknown }
  | { error: FetchBaseQueryError; data?: undefined; meta?: unknown } {
  if (
    result.data &&
    typeof result.data === "object" &&
    "success" in result.data
  ) {
    const envelope = result.data as {
      success: boolean;
      data?: unknown;
      meta?: unknown;
      error?: {
        code: string;
        message: string;
        details?: unknown;
        fields?: unknown;
      };
    };
    if (envelope.success) {
      return rtkDataResult(
        { __contract: true, payload: envelope.data, meta: envelope.meta },
        result.meta,
      );
    }
    const details = envelope.error?.details ?? envelope.error?.fields;
    return rtkErrorResult({
      status: "CUSTOM_ERROR",
      error: envelope.error?.message ?? "Request failed",
      data: envelope.error
        ? {
            code: envelope.error.code,
            message: envelope.error.message,
            details,
            fields: details,
          }
        : envelope.error,
    });
  }
  if (result.error) {
    return rtkErrorResult(
      normalizeFetchBaseQueryError(result.error),
      result.meta,
    );
  }
  return rtkDataResult(result.data, result.meta);
}

const appBaseQuery = (async (args, api, extraOptions) => {
  if (env.useMocks) {
    try {
      return {
        data: await mockRequest({
          mockKey: args.mockKey,
          params: args.params as Record<string, unknown>,
          body: args.body as Record<string, unknown>,
          url: typeof args.url === "string" ? args.url : undefined,
        }),
      };
    } catch (error) {
      return rtkErrorResult(error as FetchBaseQueryError);
    }
  }
  const requestArgs = withIdempotencyHeader(
    injectActingBranch(args, api.getState),
  );
  let result = await rawBaseQuery(requestArgs, api, extraOptions);

  const requestUrl = typeof requestArgs.url === "string" ? requestArgs.url : "";
  const guard = authRefreshGuard(requestUrl, extraOptions, [
    "/auth/refresh",
    "/auth/login",
    "/auth/otp",
  ]);
  const dispatch = api.dispatch as AppDispatch;

  if (shouldAttemptAuthRefresh(result.error, guard, env.useMocks)) {
    const refreshed = await refreshAfterUnauthorized("tenant", guard);
    if (refreshed) {
      result = (await retryAuthorizedRequest(
        rawBaseQuery,
        requestArgs,
        api,
        extraOptions,
      )) as typeof result;
    } else if (shouldForceAuthLogout("tenant", true)) {
      handleTenantUnauthorized(dispatch);
    }
  } else if (
    !env.useMocks &&
    isUnauthorizedFetchError(result.error) &&
    !guard.skipRefresh &&
    shouldForceAuthLogout("tenant", false)
  ) {
    handleTenantUnauthorized(dispatch);
  }

  if (result.error) {
    return rtkErrorResult(
      normalizeFetchBaseQueryError(result.error),
      result.meta,
    );
  }
  return unwrapContractEnvelope(result);
}) as BaseQueryFn<
  ApiArgs,
  unknown,
  FetchBaseQueryError,
  AppBaseQueryExtra,
  FetchBaseQueryMeta
>;

/** Stale-while-revalidate tier (seconds) — jewellery counter ops. */
const STALE_TIER_B = 60;

export const adminApi = createApi({
  reducerPath: "adminApi",
  baseQuery: appBaseQuery,
  /** Tier B default — lists & detail. */
  refetchOnMountOrArgChange: STALE_TIER_B,
  refetchOnFocus: true,
  tagTypes: [
    "StaffNotification",
    "Dashboard",
    "Alert",
    "Customer",
    "Enrollment",
    "Payment",
    "Cash",
    "GoldRate",
    "Message",
    "Plan",
    "Access",
    "Grievance",
    "Settings",
    "Export",
    "Report",
    "Ecommerce",
    "DigitalMetals",
    "GoldLease",
    "AiraSellQuote",
    "Assistant",
  ],
  endpoints: (builder) => ({
    login: builder.mutation<
      {
        user: Record<string, unknown>;
        accessToken: string;
        refreshToken: string;
        expiresIn: string;
        tokenType: string;
      },
      {
        tenantCode?: string;
        mobile: string;
        password: string;
        deviceId: string;
        platform?: "web" | "android" | "ios";
        appVersion?: string;
      }
    >({
      query: (body) => ({
        url: "/auth/login",
        method: "POST",
        body: {
          tenantCode: body.tenantCode,
          mobile: body.mobile,
          password: body.password,
          deviceId: body.deviceId,
          platform: body.platform ?? "web",
          appVersion: body.appVersion,
        },
        mockKey: "login",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          user: Record<string, unknown>;
          accessToken: string;
          refreshToken: string;
          expiresIn: string;
          tokenType: string;
        },
    }),
    logout: builder.mutation<
      { loggedOut: boolean },
      { refreshToken?: string } | void
    >({
      query: (body) => ({
        url: "/auth/logout",
        method: "POST",
        body: { refreshToken: body?.refreshToken },
        mockKey: "logout",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as { loggedOut: boolean },
    }),
    getMe: builder.query<Record<string, unknown>, void>({
      query: () => ({
        url: "/auth/me",
        mockKey: "getMe",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
    }),
    refreshToken: builder.mutation<
      {
        accessToken: string;
        refreshToken: string;
        expiresIn: string;
        tokenType: string;
      },
      { refreshToken: string }
    >({
      query: (body) => ({
        url: "/auth/refresh",
        method: "POST",
        body,
        mockKey: "refreshToken",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          accessToken: string;
          refreshToken: string;
          expiresIn: string;
          tokenType: string;
        },
    }),
    forgotPassword: builder.mutation<
      {
        accepted?: boolean;
        expiresIn?: number;
        sent?: boolean;
        expiresInSeconds?: number;
      },
      { tenantCode: string; mobile: string; deviceId?: string }
    >({
      query: (body) => ({
        url: "/auth/forgot-password",
        method: "POST",
        body: {
          ...body,
          deviceId: body.deviceId ?? "web-admin",
        },
        mockKey: "forgotPassword",
      }),
      transformResponse: (raw) => {
        const data = contractPayload(raw) as {
          accepted?: boolean;
          expiresIn?: number;
          sent?: boolean;
          expiresInSeconds?: number;
        };
        return {
          sent: data.sent ?? data.accepted ?? true,
          expiresInSeconds: data.expiresInSeconds ?? data.expiresIn ?? 300,
          ...data,
        };
      },
    }),
    verifyPasswordResetOtp: builder.mutation<
      { resetToken: string },
      {
        tenantCode: string;
        mobile: string;
        otp: string;
        deviceId: string;
      }
    >({
      query: (body) => ({
        url: "/public/auth/otp/verify",
        method: "POST",
        body: { ...body, purpose: "PASSWORD_RESET" },
        mockKey: "verifyPasswordResetOtp",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as { resetToken: string },
    }),
    resetPasswordWithToken: builder.mutation<
      { passwordSet: boolean },
      { resetToken: string; password: string }
    >({
      query: (body) => ({
        url: "/public/auth/set-password",
        method: "POST",
        body,
        mockKey: "resetPasswordWithToken",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as { passwordSet: boolean },
    }),
    changePassword: builder.mutation<
      { passwordChanged: boolean; sessionsRevoked: boolean },
      { currentPassword: string; newPassword: string }
    >({
      query: (body) => ({
        url: "/auth/change-password",
        method: "POST",
        body,
        mockKey: "changePassword",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          passwordChanged: boolean;
          sessionsRevoked: boolean;
        },
    }),
    logoutAll: builder.mutation<{ loggedOut: boolean }, void>({
      query: () => ({
        url: "/auth/logout-all",
        method: "POST",
        mockKey: "logoutAll",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as { loggedOut: boolean },
    }),
    getDevices: builder.query<
      {
        deviceId: string;
        platform: string;
        lastUsedAt: string;
        expiresAt: string;
      }[],
      void
    >({
      query: () => ({
        url: "/auth/devices",
        mockKey: "getDevices",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw);
        return Array.isArray(payload) ? payload : [];
      },
    }),
    revokeDevice: builder.mutation<{ revoked: boolean }, string>({
      query: (deviceId) => ({
        url: `/auth/devices/${deviceId}`,
        method: "DELETE",
        params: { deviceId },
        mockKey: "revokeDevice",
      }),
      transformResponse: (raw) => contractPayload(raw) as { revoked: boolean },
    }),
    setPassword: builder.mutation<
      { passwordSet: boolean },
      { resetToken?: string; password: string }
    >({
      query: (body) => ({
        url: "/auth/set-password",
        method: "POST",
        body,
        mockKey: "setPassword",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as { passwordSet: boolean },
    }),
    getDashboard: builder.query<
      ReturnType<typeof adaptDashboard>,
      { period?: string; branchId?: string; from?: string; to?: string } | void
    >({
      async queryFn(arg, _api, _extra, baseQuery) {
        const period = arg?.period ?? "THIS_MONTH";
        const branchId = arg?.branchId;
        // Presets are resolved by the backend on IST calendar days. Computing
        // from/to here with toISOString() shifted every range one day early
        // for Indian browsers (e.g. "This month" started on the 30th/31st).
        const range =
          arg?.from && arg?.to ? { from: arg.from, to: arg.to } : {};
        const defaultChartKeys = [
          "collection-trend",
          "collection-by-mode",
          "scheme-status-distribution",
        ];
        if (env.useMocks) {
          const bundle = (await mockRequest({
            mockKey: "dashboard",
            params: { period, branchId },
          })) as {
            summary: unknown;
            trend: unknown;
            mode: unknown;
            attention?: unknown[];
          };
          const summaryPayload = contractPayload<any>(bundle.summary);
          const chartKeys: string[] = summaryPayload?.defaultCharts?.length
            ? summaryPayload.defaultCharts
            : defaultChartKeys;
          const charts: Record<string, any> = {};
          for (const chartKey of chartKeys) {
            charts[chartKey] = adaptDashboardChart(
              chartKey,
              await mockRequest({
                mockKey: "dashboardChart",
                params: { chartKey },
              }),
            );
          }
          return {
            data: adaptDashboard(bundle.summary, bundle.trend, bundle.mode, {
              attention: bundle.attention as any[],
              charts,
              defaultCharts: chartKeys,
            }),
          };
        }
        const summary = await baseQuery({
          url: "/admin/dashboard/summary",
          params: { period, branchId, ...range },
          mockKey: "dashboard",
        });
        if (summary.error) return { error: summary.error };
        const summaryPayload = contractPayload<any>(summary.data);
        const chartKeys: string[] = summaryPayload?.defaultCharts?.length
          ? summaryPayload.defaultCharts
          : defaultChartKeys;
        const chartResponses = await Promise.all(
          chartKeys.map((chartKey) =>
            baseQuery({
              url: `/admin/dashboard/charts/${chartKey}`,
              params: {
                period,
                branchId,
                granularity: "DAY",
                ...range,
              },
              mockKey: "dashboardChart",
            }),
          ),
        );
        const charts: Record<string, any> = {};
        chartKeys.forEach((key, i) => {
          const response = chartResponses[i];
          if (response.error || response.data == null) {
            charts[key] = adaptDashboardChart(key, []);
            return;
          }
          charts[key] = adaptDashboardChart(key, response.data);
        });
        return {
          data: adaptDashboard(
            summary.data,
            charts["collection-trend"],
            charts["collection-by-mode"],
            {
              charts,
              defaultCharts: chartKeys,
            },
          ),
        };
      },
      providesTags: ["Dashboard"],
    }),
    getAlerts: builder.query<
      PortalAlert[],
      { branchId?: string; status?: string } | void
    >({
      query: (params) => ({
        url: "/admin/alerts",
        params: params ?? {},
        mockKey: "alerts",
      }),
      transformResponse: (raw) => adaptPortalAlerts(raw),
      providesTags: ["Alert"],
    }),
    dismissAlert: builder.mutation<void, string>({
      query: (alertId) => ({
        url: `/admin/alerts/${alertId}/dismiss`,
        method: "POST",
        mockKey: "dismissAlert",
        body: {},
      }),
      invalidatesTags: ["Alert", "Dashboard"],
    }),
    getCustomers: builder.query<
      ReturnType<typeof adaptCustomerList>,
      ListQueryParams & { q?: string; branchId?: string; kycStatus?: string }
    >({
      query: (params) => ({
        url: "/admin/customers",
        params,
        mockKey: "customers",
      }),
      transformResponse: adaptCustomerList,
      providesTags: ["Customer"],
    }),
    getCustomer: builder.query<Customer, string>({
      query: (id) => ({
        url: `/admin/customers/${id}`,
        params: { id },
        mockKey: "customer",
      }),
      transformResponse: adaptCustomer,
      providesTags: (_r, _e, id) => [{ type: "Customer", id }],
    }),
    getCustomerSchemes: builder.query<
      ReturnType<typeof adaptEnrollments>,
      { customerId: string } & ListQueryParams
    >({
      query: ({ customerId, ...params }) => ({
        url: `/admin/customers/${customerId}/schemes`,
        params: { id: customerId, ...params },
        mockKey: "customerSchemes",
      }),
      transformResponse: adaptEnrollments,
      providesTags: ["Enrollment"],
    }),
    getCustomerPayments: builder.query<
      ReturnType<typeof adaptCustomerResourceList<Payment>>,
      { customerId: string } & ListQueryParams
    >({
      query: ({ customerId, ...params }) => ({
        url: `/admin/customers/${customerId}/payments`,
        params: { id: customerId, ...params },
        mockKey: "customerPayments",
      }),
      transformResponse: (raw: any) =>
        adaptCustomerResourceList(raw, (value) =>
          adaptPaymentList(value?.items ?? value),
        ),
      providesTags: ["Payment"],
    }),
    getCustomerMessages: builder.query<
      ReturnType<typeof adaptCustomerResourceList<MessageLog>>,
      { customerId: string } & ListQueryParams
    >({
      query: ({ customerId, ...params }) => ({
        url: `/admin/customers/${customerId}/messages`,
        params: { id: customerId, ...params },
        mockKey: "customerMessages",
      }),
      transformResponse: (raw: any) =>
        adaptCustomerResourceList(raw, (value) => {
          const list = value?.items ?? value;
          return Array.isArray(list) ? (list as MessageLog[]) : [];
        }),
      providesTags: ["Message"],
    }),
    getCustomerEcommerceOrdersMeta: builder.query<
      { customerId: string; hasOrderHistory: boolean },
      { customerId: string }
    >({
      query: ({ customerId }) => ({
        url: `/admin/customers/${customerId}/ecommerce/orders/meta`,
        mockKey: "customerEcommerceOrdersMeta",
      }),
      transformResponse: (raw: unknown) => {
        if (raw && typeof raw === "object" && "data" in raw) {
          return (
            raw as { data: { customerId: string; hasOrderHistory: boolean } }
          ).data;
        }
        return raw as { customerId: string; hasOrderHistory: boolean };
      },
    }),
    getCustomerEcommerceOrders: builder.query<
      {
        items: Array<{
          id: string;
          orderNumber: string;
          createdAt?: string | null;
          itemSummary: string;
          totalPaise: number;
          status: string;
          attentionLabel?: string | null;
        }>;
        page: ReturnType<typeof adaptCustomerResourceList<unknown>>["page"];
        ecommerceSummary?: {
          orderCount: number;
          onlineCollectedPaise?: number;
          codCourierConfirmedPaise?: number;
          codBankRemittanceReconciledPaise?: number;
          grossCollectedPaise: number;
          refundOutflowPaise?: number;
          netCollectedPaise: number;
          label: string;
        };
      },
      { customerId: string } & ListQueryParams
    >({
      query: ({ customerId, ...params }) => ({
        url: `/admin/customers/${customerId}/ecommerce/orders`,
        params: { id: customerId, ...params },
        mockKey: "customerEcommerceOrders",
      }),
      transformResponse: (raw: any) => {
        const adapted = adaptCustomerResourceList(raw, (value) => {
          const list = Array.isArray(value?.data)
            ? value.data
            : (value?.items ?? (Array.isArray(value) ? value : []));
          return Array.isArray(list) ? list : [];
        });
        const summary = raw?.meta?.ecommerceSummary;
        return { ...adapted, ecommerceSummary: summary };
      },
      providesTags: ["Ecommerce"],
    }),
    createCustomer: builder.mutation<Customer, Partial<Customer>>({
      query: (body) => ({
        url: "/admin/customers",
        method: "POST",
        body: {
          name: body.name,
          mobile: body.phone ?? (body as { mobile?: string }).mobile,
          email: body.email || undefined,
          branchId: body.branchId || undefined,
          address: typeof body.address === "string" ? body.address : undefined,
        },
        mockKey: "createCustomer",
      }),
      transformResponse: adaptCustomer,
      invalidatesTags: ["Customer", "Dashboard"],
    }),
    updateCustomer: builder.mutation<
      Customer,
      { id: string; patch: Partial<Customer> }
    >({
      query: ({ id, patch }) => {
        const body: Record<string, unknown> = {};
        if (patch.name != null) body.name = patch.name;
        const mobile = (patch as { mobile?: string }).mobile ?? patch.phone;
        if (mobile != null) body.mobile = mobile;
        if (patch.email != null) body.email = patch.email || undefined;
        if (patch.branchId) body.branchId = patch.branchId;
        if (typeof patch.address === "string") body.address = patch.address;
        if (patch.status != null) body.status = patch.status;
        if (patch.version != null) body.expectedVersion = patch.version;
        return {
          url: `/admin/customers/${id}`,
          method: "PATCH",
          params: { id },
          body,
          mockKey: "updateCustomer",
        };
      },
      transformResponse: adaptCustomer,
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Customer", id },
        "Customer",
        "Dashboard",
      ],
    }),
    setCustomerPassword: builder.mutation<
      { customerId: string; passwordSet: boolean; mustSetPassword?: boolean },
      { id: string; password: string; mustChangeOnNextLogin?: boolean }
    >({
      query: ({ id, password, mustChangeOnNextLogin }) => ({
        url: `/admin/customers/${id}/set-password`,
        method: "POST",
        params: { id },
        body: {
          password,
          mustChangeOnNextLogin: mustChangeOnNextLogin === true,
        },
        mockKey: "setCustomerPassword",
      }),
      transformResponse: (raw) => contractPayload(raw) as any,
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Customer", id },
        "Customer",
      ],
    }),
    verifyCustomerKyc: builder.mutation<
      Customer,
      { id: string; decision: "VERIFIED" | "REJECTED"; remarks?: string }
    >({
      query: ({ id, decision, remarks }) => ({
        url: `/admin/customers/${id}/kyc/verify`,
        method: "POST",
        params: { id },
        body: {
          status: decision,
          rejectionReason: remarks,
        },
        mockKey: "verifyCustomerKyc",
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Customer", id },
        "Customer",
        "Dashboard",
      ],
    }),
    submitCustomerKyc: builder.mutation<
      Customer,
      {
        id: string;
        type: "AADHAAR" | "PAN";
        number?: string;
        frontUploadId?: string;
        backUploadId?: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/customers/${id}/kyc`,
        method: "PUT",
        params: { id },
        body,
        mockKey: "submitCustomerKyc",
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Customer", id },
        "Customer",
      ],
    }),
    updateCustomerNominee: builder.mutation<
      Customer,
      {
        id: string;
        expectedVersion: number;
        name: string;
        relationship: CustomerNomineeDetail["relationship"];
        mobile: string;
        notes?: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/customers/${id}/nominee`,
        method: "PUT",
        params: { id },
        body,
        mockKey: "updateCustomerNominee",
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Customer", id },
        "Customer",
      ],
    }),
    removeCustomerNominee: builder.mutation<
      Customer,
      { id: string; expectedVersion: number }
    >({
      query: ({ id, expectedVersion }) => ({
        url: `/admin/customers/${id}/nominee`,
        method: "DELETE",
        params: { id, expectedVersion },
        body: { expectedVersion },
        mockKey: "removeCustomerNominee",
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Customer", id },
        "Customer",
      ],
    }),
    blockCustomer: builder.mutation<
      Customer,
      {
        id: string;
        reason: string;
        blockAppAccess?: boolean;
        stopReminders?: boolean;
      }
    >({
      query: ({ id, reason }) => ({
        url: `/admin/customers/${id}/block`,
        method: "POST",
        params: { id },
        body: { reason },
        mockKey: "blockCustomer",
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Customer", id },
        "Customer",
        "Dashboard",
      ],
    }),
    unblockCustomer: builder.mutation<Customer, { id: string }>({
      query: ({ id }) => ({
        url: `/admin/customers/${id}/unblock`,
        method: "POST",
        params: { id },
        body: {},
        mockKey: "unblockCustomer",
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Customer", id },
        "Customer",
        "Dashboard",
      ],
    }),
    addCustomerNote: builder.mutation<
      { saved: boolean },
      { id: string; note: string }
    >({
      query: ({ id, note }) => ({
        url: `/admin/customers/${id}/notes`,
        method: "POST",
        params: { id },
        body: { note },
        mockKey: "addCustomerNote",
      }),
      transformResponse: (raw) => contractPayload(raw) as { saved: boolean },
      invalidatesTags: (_r, _e, { id }) => [{ type: "Customer", id }],
    }),
    getCustomerNominee: builder.query<
      CustomerNomineeDetail | Record<string, unknown>,
      string
    >({
      query: (id) => ({
        url: `/admin/customers/${id}/nominee`,
        params: { id },
        mockKey: "getCustomerNominee",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as CustomerNomineeDetail | Record<string, unknown>,
      providesTags: (_r, _e, id) => [{ type: "Customer", id }],
    }),
    getCustomerStatement: builder.query<{ blobUrl: string }, string>({
      async queryFn(id) {
        if (env.useMocks) {
          const blob = (await mockRequest({
            mockKey: "getCustomerStatement",
            params: { id },
          })) as Blob;
          return { data: { blobUrl: URL.createObjectURL(blob) } };
        }
        try {
          const blob = await fetchAuthorizedBlob(
            `/admin/customers/${id}/statement`,
          );
          return { data: { blobUrl: URL.createObjectURL(blob) } };
        } catch (error) {
          return { error: error as FetchBaseQueryError };
        }
      },
    }),
    getEnrollments: builder.query<
      ReturnType<typeof adaptEnrollments>,
      ListQueryParams & {
        q?: string;
        status?: string;
        group?: string;
        branchId?: string;
      }
    >({
      query: (params) => ({
        url: "/admin/schemes",
        params,
        mockKey: "enrollments",
      }),
      transformResponse: adaptEnrollments,
      providesTags: ["Enrollment"],
    }),
    getEnrollmentAnalytics: builder.query<
      ReturnType<typeof adaptEnrollmentAnalytics>,
      {
        branchId?: string;
        period?: string;
        from?: string;
        to?: string;
        groupBy?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/schemes/analytics",
        params: params ?? { period: "THIS_MONTH" },
        mockKey: "enrollmentAnalytics",
      }),
      transformResponse: adaptEnrollmentAnalytics,
    }),
    getEnrollment: builder.query<Enrollment, string>({
      query: (id) => ({
        url: `/admin/schemes/${id}`,
        params: { id },
        mockKey: "enrollment",
      }),
      transformResponse: adaptEnrollment,
      providesTags: (_r, _e, id) => [{ type: "Enrollment", id }],
    }),
    getSchemeLedger: builder.query<SchemeLedgerRow[], string>({
      query: (schemeId) => ({
        url: `/admin/schemes/${schemeId}/ledger`,
        params: { schemeId, limit: 200 },
        mockKey: "getSchemeLedger",
      }),
      transformResponse: adaptSchemeLedgerList,
      providesTags: (_r, _e, schemeId) => [
        { type: "Enrollment", id: schemeId },
      ],
    }),
    getSchemePassbook: builder.query<Record<string, unknown>, string>({
      query: (schemeId) => ({
        url: `/admin/schemes/${schemeId}/passbook`,
        params: { schemeId },
        mockKey: "getSchemePassbook",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      providesTags: (_r, _e, schemeId) => [
        { type: "Enrollment", id: schemeId },
      ],
    }),
    getMaturityProjection: builder.query<Record<string, unknown>, string>({
      query: (schemeId) => ({
        url: `/admin/schemes/${schemeId}/maturity-projection`,
        params: { schemeId },
        mockKey: "getMaturityProjection",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
    }),
    getSchemePaymentIntents: builder.query<
      ReturnType<typeof adaptListBundle>,
      string
    >({
      query: (schemeId) => ({
        url: `/admin/schemes/${schemeId}/payment-intents`,
        params: { schemeId },
        mockKey: "getSchemePaymentIntents",
      }),
      transformResponse: adaptListBundle,
      providesTags: ["Payment"],
    }),
    recomputeScheme: builder.mutation<unknown, string>({
      query: (schemeId) => ({
        url: `/admin/schemes/${schemeId}/recompute`,
        method: "POST",
        params: { schemeId },
        mockKey: "recomputeScheme",
      }),
      invalidatesTags: (_r, _e, schemeId) => [
        { type: "Enrollment", id: schemeId },
        "Enrollment",
        "Report",
      ],
    }),
    applyFlexibleLock: builder.mutation<unknown, string>({
      query: (schemeId) => ({
        url: `/admin/flexible-locks/${schemeId}/apply`,
        method: "POST",
        params: { schemeId },
        mockKey: "applyFlexibleLock",
      }),
      invalidatesTags: (_r, _e, schemeId) => [
        { type: "Enrollment", id: schemeId },
        "Enrollment",
        "Report",
      ],
    }),
    getPayableRange: builder.query<
      PayableQuote,
      { schemeId: string; targetCycle?: string }
    >({
      query: ({ schemeId, targetCycle }) => ({
        url: `/admin/schemes/${schemeId}/payable-range`,
        params: { id: schemeId, targetCycle },
        mockKey: "payableRange",
      }),
      transformResponse: adaptPayableRange,
      providesTags: (_r, _e, arg) => [{ type: "Enrollment", id: arg.schemeId }],
    }),
    getSettlementPreview: builder.query<
      SettlementPreview,
      { schemeId: string; type: SettlementPreviewType; mode?: string }
    >({
      query: ({ schemeId, type, mode }) => ({
        url: `/admin/schemes/${schemeId}/settlement-preview`,
        params: { id: schemeId, type, ...(mode ? { mode } : {}) },
        mockKey: "settlementPreview",
      }),
      transformResponse: (raw, _meta, arg) =>
        adaptSettlementPreview(raw, arg.type),
      providesTags: (_r, _e, arg) => [{ type: "Enrollment", id: arg.schemeId }],
    }),
    redeemEnrollment: builder.mutation<
      RedemptionRecord,
      {
        schemeId: string;
        mode: string;
        expectedVersion: number;
        expectedFinalValue: number;
        remarks?: string;
        billNumber?: string;
      }
    >({
      query: ({
        schemeId,
        mode,
        expectedVersion,
        expectedFinalValue,
        remarks,
        billNumber,
      }) => ({
        url: `/admin/schemes/${schemeId}/redeem`,
        method: "POST",
        params: { id: schemeId },
        body: {
          mode,
          expectedVersion,
          modeDetails: {
            expectedFinalValuePaise: Math.round(expectedFinalValue * 100),
            remarks,
            ...(billNumber ? { billNumber } : {}),
          },
        },
        mockKey: "redeemEnrollment",
      }),
      transformResponse: adaptRedemptionRecord,
      invalidatesTags: (_r, _e, { schemeId }) => [
        { type: "Enrollment", id: schemeId },
        "Enrollment",
        "Dashboard",
        "Report",
      ],
    }),
    closePrematureEnrollment: builder.mutation<
      RedemptionRecord,
      {
        schemeId: string;
        mode: string;
        expectedVersion: number;
        reason: string;
        remarks?: string;
        acknowledgePenalty: boolean;
        acknowledgeBenefitForfeit: boolean;
        expectedFinalValue: number;
        billNumber?: string;
      }
    >({
      query: ({
        schemeId,
        mode,
        expectedVersion,
        reason,
        remarks,
        acknowledgePenalty,
        acknowledgeBenefitForfeit,
        expectedFinalValue,
        billNumber,
      }) => ({
        url: `/admin/schemes/${schemeId}/close-premature`,
        method: "POST",
        params: { id: schemeId },
        body: {
          mode,
          expectedVersion,
          modeDetails: {
            reason,
            remarks,
            acknowledgePenalty,
            acknowledgeBenefitForfeit,
            expectedFinalValuePaise: Math.round(expectedFinalValue * 100),
            ...(billNumber ? { billNumber } : {}),
          },
        },
        mockKey: "closePrematureEnrollment",
      }),
      transformResponse: adaptRedemptionRecord,
      invalidatesTags: (_r, _e, { schemeId }) => [
        { type: "Enrollment", id: schemeId },
        "Enrollment",
        "Dashboard",
        "Report",
      ],
    }),
    validateEnrolment: builder.mutation<
      import("@/src/components/common/enrol-validation-panel").EnrolValidationPreview,
      Record<string, unknown>
    >({
      query: (body) => {
        const wire: Record<string, unknown> = { ...body };
        if (wire.amount != null) {
          wire.installmentAmountPaise = Math.round(Number(wire.amount) * 100);
        }
        return {
          url: "/admin/schemes/enrol/validate",
          method: "POST",
          body: wire,
          mockKey: "validateEnrolment",
        };
      },
      transformResponse: adaptEnrolValidation,
    }),
    checkCustomerMobile: builder.query<
      {
        available: boolean;
        existingCustomerId?: string;
        customerName?: string;
      },
      string
    >({
      query: (mobile) => ({
        url: "/admin/customers/check-mobile",
        params: { mobile },
        mockKey: "checkMobile",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload<any>(raw) ?? {};
        return {
          ...payload,
          available: payload.available ?? !payload.exists,
        };
      },
    }),
    createEnrollment: builder.mutation<
      Enrollment,
      {
        customerId: string;
        planId: string;
        amount: number;
        collectionFrequency?: import("@/src/types/collection").CollectionFrequency;
        firstInstallmentMode: "COLLECT_NOW" | "START_NEXT_CYCLE";
        firstInstallmentAction?:
          | "RECORD_MANUAL_PAYMENT"
          | "CREATE_PAYMENT_LINK";
        payment?: {
          amountPaise?: number;
          mode: "CASH" | "CARD" | "UPI" | "BANK_TRANSFER";
          reference?: string;
          remarks?: string;
        };
      }
    >({
      query: (body) => ({
        url: "/admin/schemes/enrol",
        method: "POST",
        body: {
          customerId: body.customerId,
          planId: body.planId,
          installmentAmountPaise: Math.round(body.amount * 100),
          collectionFrequency: body.collectionFrequency,
          firstInstallmentMode: body.firstInstallmentMode,
          firstInstallmentAction: body.firstInstallmentAction,
          ...(body.payment ? { payment: body.payment } : {}),
        },
        mockKey: "createEnrollment",
      }),
      transformResponse: adaptEnrollment,
      invalidatesTags: ["Enrollment", "Customer", "Dashboard", "Report"],
    }),
    recordPayment: builder.mutation<
      Payment,
      {
        schemeId: string;
        amount: number;
        mode: Payment["mode"];
        idempotencyKey: string;
        paidAt?: string;
        reference?: string;
        remarks?: string;
        targetCycle?: string | null;
        expectedPositionVersion?: number | null;
      }
    >({
      query: (body) => ({
        url: "/admin/payments",
        method: "POST",
        body: {
          schemeId: body.schemeId,
          amountPaise: Math.round(body.amount * 100),
          mode: body.mode,
          ...(body.reference ? { reference: body.reference } : {}),
          ...(body.remarks ? { remarks: body.remarks } : {}),
          ...(body.targetCycle ? { targetCycle: body.targetCycle } : {}),
          ...(body.expectedPositionVersion != null
            ? { expectedPositionVersion: body.expectedPositionVersion }
            : {}),
        },
        headers: { "X-Idempotency-Key": body.idempotencyKey },
        mockKey: "recordPayment",
      }),
      transformResponse: (raw) => {
        const item = contractPayload<any>(raw) ?? raw;
        return adaptPaymentList(Array.isArray(item) ? item : [item])[0];
      },
      invalidatesTags: [
        "Payment",
        "Enrollment",
        "Customer",
        "Dashboard",
        "Report",
      ],
    }),
    getDues: builder.query<
      ReturnType<typeof adaptDueList>,
      ListQueryParams &
        DateRangeQueryParams & { kind?: string; q?: string; preset?: string }
    >({
      query: (params) => ({ url: "/admin/dues", params, mockKey: "dues" }),
      transformResponse: adaptDueList,
      providesTags: ["Enrollment"],
    }),
    getPayments: builder.query<
      ReturnType<typeof adaptPayments>,
      | (ListQueryParams & {
          from?: string;
          to?: string;
          status?: string;
          isLateSuccess?: boolean;
          q?: string;
          schemeId?: string;
          customerId?: string;
          gatewayAccountKey?: string;
        })
      | void
    >({
      query: (params) => {
        const p = params ?? {};
        return {
          url: "/admin/payments",
          params: {
            includeSummary: true,
            includeCharts: true,
            from: p.from,
            to: p.to,
            status: p.status,
            isLateSuccess: p.isLateSuccess,
            q: p.q,
            schemeId: p.schemeId,
            customerId: p.customerId,
            gatewayAccountKey: p.gatewayAccountKey,
            cursor: p.cursor,
            limit: p.limit,
          },
          mockKey: "payments",
        };
      },
      transformResponse: adaptPayments,
      providesTags: ["Payment"],
    }),
    getPayment: builder.query<Record<string, unknown>, string>({
      query: (paymentId) => ({
        url: `/admin/payments/${paymentId}`,
        params: { paymentId },
        mockKey: "getPayment",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      providesTags: (_r, _e, paymentId) => [{ type: "Payment", id: paymentId }],
    }),
    getPendingPayments: builder.query<
      ReturnType<typeof adaptListBundle>,
      ListQueryParams | void
    >({
      query: (params) => ({
        url: "/admin/payments/pending",
        params: params ?? {},
        mockKey: "getPendingPayments",
      }),
      transformResponse: adaptListBundle,
      providesTags: ["Payment"],
    }),
    getLateSuccessPayments: builder.query<
      ReturnType<typeof adaptListBundle>,
      ListQueryParams | void
    >({
      query: (params) => ({
        url: "/admin/payments/late-success",
        params: params ?? {},
        mockKey: "getLateSuccessPayments",
      }),
      transformResponse: adaptListBundle,
      providesTags: ["Payment"],
    }),
    reversePayment: builder.mutation<
      unknown,
      { paymentId: string; reason?: string }
    >({
      query: ({ paymentId, ...body }) => ({
        url: `/admin/payments/${paymentId}/reverse`,
        method: "POST",
        params: { paymentId },
        body,
        mockKey: "reversePayment",
      }),
      invalidatesTags: ["Payment", "Enrollment", "Cash", "Dashboard", "Report"],
    }),
    pollPaymentStatus: builder.mutation<
      {
        paymentId: string;
        paymentStatus: string;
        providerState: string | null;
        reconciledAt: string;
        outcome: string;
        requiresReview: boolean;
        reviewReason: string | null;
      },
      string
    >({
      query: (paymentId) => ({
        url: `/admin/payments/${paymentId}/poll-status`,
        method: "POST",
        params: { paymentId },
        mockKey: "pollPaymentStatus",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          paymentId: string;
          paymentStatus: string;
          providerState: string | null;
          reconciledAt: string;
          outcome: string;
          requiresReview: boolean;
          reviewReason: string | null;
        },
      invalidatesTags: ["Payment"],
    }),
    initiatePaymentRefund: builder.mutation<
      Record<string, any>,
      {
        paymentId: string;
        amountPaise: number;
        reason: string;
        idempotencyKey: string;
      }
    >({
      query: ({ paymentId, idempotencyKey, ...body }) => ({
        url: `/admin/payments/${paymentId}/refunds`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "initiatePaymentRefund",
      }),
      transformResponse: (raw) => contractPayload(raw) as Record<string, any>,
      invalidatesTags: ["Payment", "Enrollment", "Dashboard", "Report"],
    }),
    getPostSettlementRefundCases: builder.query<
      {
        data: Record<string, unknown>[];
        meta: { total: number; pendingCount: number };
      },
      { status?: string } | void
    >({
      query: (params) => ({
        url: "/admin/post-settlement-refund-cases",
        params: params ?? {},
        mockKey: "postSettlementRefundCases",
      }),
      transformResponse: (raw) => {
        const value = contractPayload<any>(raw);
        const data = Array.isArray(value) ? value : (value?.data ?? []);
        const meta =
          (raw as { meta?: { total?: number; pendingCount?: number } })?.meta ??
          {};
        return {
          data,
          meta: {
            total: meta.total ?? data.length,
            pendingCount: meta.pendingCount ?? 0,
          },
        };
      },
      providesTags: ["Payment"],
    }),
    getPostSettlementRefundCase: builder.query<Record<string, unknown>, string>(
      {
        query: (caseId) => ({
          url: `/admin/post-settlement-refund-cases/${caseId}`,
          mockKey: "postSettlementRefundCase",
        }),
        transformResponse: (raw) =>
          contractPayload(raw) as Record<string, unknown>,
        providesTags: (_result, _err, caseId) => [
          { type: "Payment", id: `post-settlement-${caseId}` },
        ],
      },
    ),
    resolvePostSettlementRefundCase: builder.mutation<
      Record<string, unknown>,
      {
        caseId: string;
        disposition: string;
        reason: string;
        expectedVersion: number;
      }
    >({
      query: ({ caseId, ...body }) => ({
        url: `/admin/post-settlement-refund-cases/${caseId}/resolve`,
        method: "POST",
        body,
        mockKey: "resolvePostSettlementRefundCase",
      }),
      invalidatesTags: ["Payment"],
    }),
    listPaymentRefunds: builder.query<Record<string, any>[], string>({
      query: (paymentId) => ({
        url: `/admin/payments/${paymentId}/refunds`,
        mockKey: "listPaymentRefunds",
      }),
      transformResponse: (raw) => {
        const value = contractPayload<any>(raw) ?? [];
        return Array.isArray(value) ? value : (value.items ?? value.data ?? []);
      },
      providesTags: ["Payment"],
    }),
    reconcilePaymentRefund: builder.mutation<
      Record<string, any>,
      { paymentId: string; refundId: string; idempotencyKey: string }
    >({
      query: ({ paymentId, refundId, idempotencyKey }) => ({
        url: `/admin/payments/${paymentId}/refunds/${refundId}/reconcile`,
        method: "POST",
        body: {},
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "reconcilePaymentRefund",
      }),
      transformResponse: (raw) => contractPayload(raw) as Record<string, any>,
      invalidatesTags: ["Payment"],
    }),
    releasePaymentRefundReservation: builder.mutation<
      Record<string, any>,
      {
        paymentId: string;
        refundId: string;
        reason: string;
        evidence?: string;
        providerConfirmedNotAccepted?: boolean;
        idempotencyKey: string;
      }
    >({
      query: ({ paymentId, refundId, idempotencyKey, ...body }) => ({
        url: `/admin/payments/${paymentId}/refunds/${refundId}/release`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "releasePaymentRefundReservation",
      }),
      transformResponse: (raw) => contractPayload(raw) as Record<string, any>,
      invalidatesTags: ["Payment"],
    }),
    reconcilePayment: builder.mutation<unknown, string>({
      query: (paymentId) => ({
        url: `/admin/payments/${paymentId}/reconcile`,
        method: "POST",
        params: { paymentId },
        mockKey: "reconcilePayment",
      }),
      invalidatesTags: ["Payment", "Enrollment", "Dashboard", "Report"],
    }),
    getPaymentReceipt: builder.query<
      | { kind: "blob"; blobUrl: string; contentType: string }
      | { kind: "json"; payload: unknown },
      string
    >({
      async queryFn(paymentId) {
        if (env.useMocks) {
          const data = await mockRequest({
            mockKey: "getPaymentReceipt",
            params: { paymentId },
          });
          if (data instanceof Blob) {
            return {
              data: {
                kind: "blob",
                blobUrl: URL.createObjectURL(data),
                contentType: data.type || "application/pdf",
              },
            };
          }
          return {
            data: {
              kind: "json",
              payload: contractPayload(data),
            },
          };
        }
        try {
          const result = await fetchAuthorizedMaybeBlob(
            `/admin/payments/${paymentId}/receipt`,
          );
          if (result.kind === "blob") {
            return {
              data: {
                kind: "blob",
                blobUrl: URL.createObjectURL(result.blob),
                contentType: result.contentType,
              },
            };
          }
          return { data: { kind: "json", payload: result.payload } };
        } catch (error) {
          return { error: error as FetchBaseQueryError };
        }
      },
    }),
    getPaymentPassbookImage: builder.query<{ blobUrl: string }, string>({
      async queryFn(paymentId) {
        if (env.useMocks) {
          const blob = (await mockRequest({
            mockKey: "getPaymentPassbookImage",
            params: { paymentId },
          })) as Blob;
          return { data: { blobUrl: URL.createObjectURL(blob) } };
        }
        try {
          const blob = await fetchAuthorizedBlob(
            `/admin/payments/${paymentId}/passbook-image`,
          );
          return { data: { blobUrl: URL.createObjectURL(blob) } };
        } catch (error) {
          return { error: error as FetchBaseQueryError };
        }
      },
    }),
    regeneratePassbookImage: builder.mutation<
      { blobUrl?: string; payload?: unknown },
      string
    >({
      async queryFn(paymentId) {
        if (env.useMocks) {
          const data = await mockRequest({
            mockKey: "regeneratePassbookImage",
            params: { paymentId },
          });
          if (data instanceof Blob) {
            return { data: { blobUrl: URL.createObjectURL(data) } };
          }
          return { data: { payload: contractPayload(data) } };
        }
        try {
          const token =
            typeof window !== "undefined"
              ? localStorage.getItem("swarnagrow.accessToken")
              : null;
          const response = await fetch(
            `${env.apiBaseUrl.replace(/\/$/, "")}/admin/payments/${paymentId}/passbook-image/regenerate`,
            {
              method: "POST",
              headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                Accept: "application/pdf,image/*,application/json,*/*",
                "X-Idempotency-Key": newIdempotencyKey(),
              },
            },
          );
          if (!response.ok) {
            return {
              error: {
                status: response.status,
                data: await response.text().catch(() => null),
              } as FetchBaseQueryError,
            };
          }
          const contentType = response.headers.get("content-type") ?? "";
          if (
            contentType.includes("application/pdf") ||
            contentType.includes("image/") ||
            contentType.includes("octet-stream")
          ) {
            const blob = await response.blob();
            return { data: { blobUrl: URL.createObjectURL(blob) } };
          }
          const envelope = (await response.json()) as {
            success?: boolean;
            data?: unknown;
          };
          return {
            data: {
              payload: envelope?.success ? envelope.data : envelope,
            },
          };
        } catch (error) {
          return { error: error as FetchBaseQueryError };
        }
      },
      invalidatesTags: ["Payment"],
    }),
    getPaymentLinks: builder.query<
      ReturnType<typeof adaptListBundle>,
      ListQueryParams | void
    >({
      query: (params) => ({
        url: "/admin/payment-links",
        params: params ?? {},
        mockKey: "getPaymentLinks",
      }),
      transformResponse: adaptListBundle,
      providesTags: ["Payment"],
    }),
    cancelPaymentLink: builder.mutation<unknown, string>({
      query: (linkId) => ({
        url: `/admin/payment-links/${linkId}/cancel`,
        method: "POST",
        params: { linkId },
        mockKey: "cancelPaymentLink",
      }),
      invalidatesTags: ["Payment"],
    }),
    getCashOverview: builder.query<
      ReturnType<typeof adaptCashOverview>,
      { branchId?: string } | void
    >({
      query: (params) => ({
        url: "/admin/cash/overview",
        params: params ?? {},
        mockKey: "cashOverview",
      }),
      transformResponse: adaptCashOverview,
      providesTags: ["Cash"],
    }),
    getCashStaffBalances: builder.query<
      ReturnType<typeof adaptCashStaffBalances>,
      ListQueryParams | void
    >({
      query: (params) => ({
        url: "/admin/cash/staff-balances",
        params: params ?? {},
        mockKey: "cashStaffBalances",
      }),
      transformResponse: adaptCashStaffBalances,
      providesTags: ["Cash"],
    }),
    getCashHandovers: builder.query<
      ReturnType<typeof adaptCashHandovers>,
      ListQueryParams & DateRangeQueryParams
    >({
      query: (params) => ({
        url: "/admin/cash/handovers",
        params,
        mockKey: "cashHandovers",
      }),
      transformResponse: adaptCashHandovers,
      providesTags: ["Cash"],
    }),
    getCashReport: builder.query<
      ReturnType<typeof adaptCashReport>,
      ListQueryParams &
        DateRangeQueryParams & { groupBy?: "STAFF" | "DAY" | "BRANCH" }
    >({
      query: (params) => ({
        url: "/admin/cash/report",
        params,
        mockKey: "cashReport",
      }),
      transformResponse: adaptCashReport,
      providesTags: ["Cash"],
    }),
    acceptHandover: builder.mutation<
      CashHandover,
      {
        id: string;
        acceptedAmountPaise?: number;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/cash/handovers/${id}/accept`,
        method: "POST",
        params: { id },
        body,
        mockKey: "acceptHandover",
      }),
      invalidatesTags: ["Cash", "Dashboard", "Report"],
    }),
    rejectHandover: builder.mutation<
      CashHandover,
      { id: string; reason: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/cash/handovers/${id}/reject`,
        method: "POST",
        params: { id },
        body,
        mockKey: "rejectHandover",
      }),
      invalidatesTags: ["Cash", "Dashboard", "Report"],
    }),
    resolveHandoverDiscrepancy: builder.mutation<
      CashHandover,
      {
        id: string;
        acceptedAmountPaise: number;
        reason?: string;
      }
    >({
      query: ({ id, acceptedAmountPaise, reason }) => ({
        url: `/admin/cash/handovers/${id}/resolve-discrepancy`,
        method: "POST",
        params: { id },
        body: {
          accepted: true,
          acceptedAmountPaise,
          ...(reason ? { reason } : {}),
        },
        mockKey: "resolveHandoverDiscrepancy",
      }),
      invalidatesTags: ["Cash", "Dashboard", "Report"],
    }),
    /** @deprecated use acceptHandover / rejectHandover */
    updateHandover: builder.mutation<
      CashHandover,
      { id: string; status: CashHandover["status"] }
    >({
      query: ({ id, status }) => ({
        url:
          status === "REJECTED"
            ? `/admin/cash/handovers/${id}/reject`
            : `/admin/cash/handovers/${id}/accept`,
        method: "POST",
        params: { id },
        body: { status },
        mockKey: status === "REJECTED" ? "rejectHandover" : "acceptHandover",
      }),
      invalidatesTags: ["Cash", "Dashboard", "Report"],
    }),
    createAdminHandover: builder.mutation<
      CashHandover,
      {
        staffId: string;
        amountPaise: number;
        receiptCount: number;
        autoAccept: boolean;
        acceptanceRemarks?: string;
        idempotencyKey: string;
      }
    >({
      async queryFn(body, _api, _extra, baseQuery) {
        if (env.useMocks) {
          try {
            const data = (await mockRequest({
              mockKey: "createAdminHandover",
              body: body as unknown as Record<string, unknown>,
            })) as CashHandover;
            return { data };
          } catch (error) {
            return { error: error as FetchBaseQueryError };
          }
        }
        const created = await baseQuery({
          url: "/admin/cash/handovers",
          method: "POST",
          body: {
            staffId: body.staffId,
            amountPaise: body.amountPaise,
            remarks: body.acceptanceRemarks,
          },
          headers: { "X-Idempotency-Key": body.idempotencyKey },
          mockKey: "createAdminHandover",
        });
        if (created.error) return { error: created.error };
        const payload = contractPayload<any>(created.data) ?? created.data;
        const handoverId = String(payload?._id ?? payload?.id ?? "");
        if (body.autoAccept && handoverId) {
          const accepted = await baseQuery({
            url: `/admin/cash/handovers/${handoverId}/accept`,
            method: "POST",
            body: {
              acceptedAmountPaise: body.amountPaise,
              reason: body.acceptanceRemarks,
            },
            headers: {
              "X-Idempotency-Key": `${body.idempotencyKey}:accept`,
            },
            mockKey: "acceptHandover",
          });
          if (accepted.error) return { error: accepted.error };
          const settled = contractPayload<any>(accepted.data) ?? accepted.data;
          return {
            data: {
              ...adaptCashHandovers({ data: [settled] }).items[0],
              ...settled,
              handoverNo:
                settled.handoverNumber ??
                settled.handoverNo ??
                String(settled._id ?? handoverId),
            } as CashHandover,
          };
        }
        return {
          data: {
            ...adaptCashHandovers({ data: [payload] }).items[0],
            ...payload,
            handoverNo:
              payload.handoverNumber ??
              payload.handoverNo ??
              String(payload._id ?? handoverId),
          } as CashHandover,
        };
      },
      invalidatesTags: ["Cash", "Dashboard", "Report"],
    }),
    createCashAdjustment: builder.mutation<
      Record<string, unknown>,
      {
        staffId: string;
        direction: "CREDIT" | "DEBIT";
        amountPaise: number;
        reason: string;
      }
    >({
      query: (body) => ({
        url: "/admin/cash/adjustments",
        method: "POST",
        body,
        mockKey: "createCashAdjustment",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      invalidatesTags: ["Cash", "Dashboard", "Report"],
    }),
    getHandover: builder.query<CashHandoverDetail, string>({
      query: (id) => ({
        url: `/admin/cash/handovers/${id}`,
        params: { id },
        mockKey: "handover",
      }),
      transformResponse: adaptCashHandoverDetail,
      providesTags: (_r, _e, id) => [{ type: "Cash", id: `handover-${id}` }],
    }),
    getMaturities: builder.query<
      ReturnType<typeof adaptListBundle>,
      (ListQueryParams & DateRangeQueryParams & { branchId?: string }) | void
    >({
      query: (params) => ({
        url: "/admin/maturities",
        params: params ?? {},
        mockKey: "maturities",
      }),
      transformResponse: adaptListBundle,
      providesTags: ["Enrollment"],
    }),
    getGlobalSearch: builder.query<
      GlobalSearchResult,
      { q: string; branchId?: string; limit?: number }
    >({
      query: ({ q, branchId, limit }) => ({
        url: "/admin/search",
        params: { q, branchId, limit },
        mockKey: "globalSearch",
      }),
      transformResponse: adaptGlobalSearch,
    }),
    getGoldRateCurrent: builder.query<
      { isSetForToday: boolean; ratePerGram?: number; effectiveAt?: string },
      { branchId?: string } | void
    >({
      query: (params) => ({
        url: "/admin/gold-rate/current",
        params: params ?? {},
        mockKey: "goldRateCurrent",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload<any>(raw) ?? {};
        const rate =
          payload.ratePerGramPaise != null
            ? Number(payload.ratePerGramPaise) / 100
            : payload.ratePerGram != null
              ? Number(payload.ratePerGram)
              : undefined;
        const istToday = businessTodayYmd();
        const effectiveDate = String(
          payload.effectiveDate ?? payload.effectiveAt ?? "",
        ).slice(0, 10);
        return {
          isSetForToday:
            typeof payload.isSetForToday === "boolean"
              ? payload.isSetForToday
              : Boolean(rate) && effectiveDate === istToday,
          ratePerGram: rate,
          effectiveAt: payload.effectiveAt ?? payload.effectiveDate,
        };
      },
      providesTags: ["GoldRate"],
    }),
    getGoldRates: builder.query<
      ReturnType<typeof adaptGoldHistory>,
      ListQueryParams | void
    >({
      query: (params) => ({
        url: "/admin/gold-rate/history",
        params: params ?? {},
        mockKey: "goldRates",
      }),
      transformResponse: adaptGoldHistory,
      providesTags: ["GoldRate"],
    }),
    addGoldRate: builder.mutation<
      GoldRate & { notification?: Record<string, unknown> },
      {
        ratePerGram: number;
        branch: string;
        idempotencyKey: string;
        effectiveDate?: string;
        notification?: { enabled: boolean };
      }
    >({
      query: (body) => ({
        url: "/admin/gold-rate",
        method: "POST",
        body: {
          ratePerGramPaise: Math.round(body.ratePerGram * 100),
          effectiveDate: body.effectiveDate ?? businessTodayYmd(),
          branchId:
            !body.branch ||
            body.branch === "ALL" ||
            body.branch === "All branches"
              ? null
              : body.branch,
          ...(body.notification ? { notification: body.notification } : {}),
        },
        headers: { "X-Idempotency-Key": body.idempotencyKey },
        mockKey: "addGoldRate",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as GoldRate & {
          notification?: Record<string, unknown>;
        },
      invalidatesTags: ["GoldRate", "Dashboard"],
    }),
    getAutoRates: builder.query<AutoRatesState, Exclude<AutoRateSectionKey, "digitalMetals">>({
      query: (section) => ({
        url:
          section === "scheme"
            ? "/admin/gold-rate/auto"
            : "/admin/ecommerce/gold-rates/auto",
        mockKey: "autoRates",
      }),
      transformResponse: (raw) => contractPayload(raw) as AutoRatesState,
      providesTags: ["GoldRate", "Ecommerce"],
    }),
    putAutoRates: builder.mutation<
      AutoRatesState,
      { section: Exclude<AutoRateSectionKey, "digitalMetals">; body: AutoRatePutBody }
    >({
      query: ({ section, body }) => ({
        url:
          section === "scheme"
            ? "/admin/gold-rate/auto"
            : "/admin/ecommerce/gold-rates/auto",
        method: "PUT",
        body,
        mockKey: "putAutoRates",
      }),
      transformResponse: (raw) => contractPayload(raw) as AutoRatesState,
      invalidatesTags: ["GoldRate", "Ecommerce", "Dashboard"],
    }),
    getDigitalMetalsAutoRates: builder.query<AutoRatesState, void>({
      query: () => ({
        url: "/admin/digital-metals/rates/auto",
        mockKey: "digitalMetalsAutoRates",
      }),
      transformResponse: (raw) => contractPayload(raw) as AutoRatesState,
      providesTags: ["GoldRate"],
    }),
    putDigitalMetalsAutoRates: builder.mutation<AutoRatesState, DigitalMetalsAutoRatePutBody>({
      query: (body) => ({
        url: "/admin/digital-metals/rates/auto",
        method: "PUT",
        body,
        mockKey: "putDigitalMetalsAutoRates",
      }),
      transformResponse: (raw) => contractPayload(raw) as AutoRatesState,
      invalidatesTags: ["GoldRate", "Dashboard"],
    }),
    getGoldRateNotifications: builder.query<
      { items: Record<string, unknown>[]; meta: Record<string, unknown> },
      { limit?: number; cursor?: string } | void
    >({
      query: (params) => ({
        url: "/admin/gold-rate/notifications",
        params: params ?? {},
        mockKey: "goldRateNotifications",
      }),
      transformResponse: (raw) => ({
        items: (contractPayload(raw) as Record<string, unknown>[]) ?? [],
        meta: contractMeta(raw) as Record<string, unknown>,
      }),
    }),
    getReports: builder.query<
      ReturnType<typeof adaptAdminReport>,
      ListQueryParams &
        DateRangeQueryParams & {
          reportKey: string;
          branchId?: string;
          planId?: string;
          staffId?: string;
          customerId?: string;
          groupBy?: string;
        }
    >({
      query: ({ reportKey, ...params }) => ({
        url: `/admin/reports/${reportKey}`,
        params: { reportKey, ...params },
        mockKey: "reports",
      }),
      transformResponse: adaptAdminReport,
      providesTags: ["Report"],
    }),
    assistantChat: builder.mutation<
      import("@/src/types/assistant").AssistantBundle,
      {
        message: string;
        conversationId?: string;
      }
    >({
      query: (body) => ({
        url: "/admin/assistant/chat",
        method: "POST",
        body,
        mockKey: "assistantChat",
      }),
      transformResponse: (response: unknown) =>
        contractPayload(
          response,
        ) as import("@/src/types/assistant").AssistantBundle,
      invalidatesTags: ["Assistant"],
    }),
    listAssistantConversations: builder.query<
      {
        items: import("@/src/types/assistant").AssistantConversationSummary[];
        meta: import("@/src/types/assistant").AssistantCursorPageMeta;
      },
      { cursor?: string; limit?: number }
    >({
      query: (params) => ({
        url: "/admin/assistant/conversations",
        params,
        mockKey: "listAssistantConversations",
      }),
      transformResponse: (raw) => {
        const meta = contractMeta(
          raw,
        ) as import("@/src/types/assistant").AssistantCursorPageMeta;
        const payload = contractPayload(raw);
        const items = (
          Array.isArray(payload) ? payload : []
        ) as import("@/src/types/assistant").AssistantConversationSummary[];
        return {
          items,
          meta: {
            nextCursor: meta?.nextCursor ?? null,
            hasMore: Boolean(meta?.hasMore),
            limit: meta?.limit,
          },
        };
      },
      providesTags: ["Assistant"],
    }),
    listAssistantMessages: builder.query<
      {
        items: import("@/src/types/assistant").AssistantChatMessage[];
        meta: import("@/src/types/assistant").AssistantCursorPageMeta;
      },
      { conversationId: string; cursor?: string; limit?: number }
    >({
      query: ({ conversationId, ...params }) => ({
        url: `/admin/assistant/conversations/${conversationId}/messages`,
        params,
        mockKey: "listAssistantMessages",
      }),
      transformResponse: (raw) => {
        const meta = contractMeta(
          raw,
        ) as import("@/src/types/assistant").AssistantCursorPageMeta;
        const payload = contractPayload(
          raw,
        ) as import("@/src/types/assistant").AssistantChatMessage[];
        const items = Array.isArray(payload) ? payload : [];
        return {
          items,
          meta: {
            nextCursor: meta?.nextCursor ?? null,
            hasMore: Boolean(meta?.hasMore),
            limit: meta?.limit,
          },
        };
      },
      providesTags: (_result, _err, arg) => [
        { type: "Assistant", id: arg.conversationId },
      ],
    }),
    deleteAssistantConversation: builder.mutation<
      { deleted: boolean },
      { conversationId: string }
    >({
      query: ({ conversationId }) => ({
        url: `/admin/assistant/conversations/${conversationId}`,
        method: "DELETE",
        mockKey: "deleteAssistantConversation",
      }),
      transformResponse: (raw) => contractPayload(raw) as { deleted: boolean },
      invalidatesTags: ["Assistant"],
    }),
    getPlans: builder.query<
      ReturnType<typeof adaptPlans>,
      | (ListQueryParams & {
          status?: string;
          valueBasis?: string;
          paymentPattern?: string;
          branchId?: string;
          enrolableOnly?: boolean;
          q?: string;
        })
      | void
    >({
      query: (params) => ({
        url: "/admin/scheme-plans",
        params: params ?? {},
        mockKey: "plans",
      }),
      transformResponse: adaptPlans,
      providesTags: ["Plan"],
    }),
    createPlan: builder.mutation<
      SchemePlan,
      Partial<SchemePlan> | Record<string, unknown>
    >({
      query: (body) => ({
        url: "/admin/scheme-plans",
        method: "POST",
        body,
        mockKey: "createPlan",
      }),
      invalidatesTags: ["Plan"],
    }),
    getPlan: builder.query<Record<string, unknown>, string>({
      query: (planId) => ({
        url: `/admin/scheme-plans/${planId}`,
        params: { planId },
        mockKey: "planDetail",
      }),
      transformResponse: adaptPlanDetail,
      providesTags: (_r, _e, planId) => [{ type: "Plan", id: planId }],
    }),
    getPlanStats: builder.query<Record<string, unknown>, string>({
      query: (planId) => ({
        url: `/admin/scheme-plans/${planId}/stats`,
        params: { planId },
        mockKey: "planStats",
      }),
      transformResponse: adaptPlanStats,
      providesTags: (_r, _e, planId) => [{ type: "Plan", id: planId }],
    }),
    patchPlan: builder.mutation<
      SchemePlan,
      { planId: string; body: Record<string, unknown> }
    >({
      query: ({ planId, body }) => ({
        url: `/admin/scheme-plans/${planId}`,
        method: "PATCH",
        params: { planId },
        body,
        mockKey: "patchPlan",
      }),
      invalidatesTags: (_r, _e, { planId }) => [
        "Plan",
        { type: "Plan", id: planId },
      ],
    }),
    activatePlan: builder.mutation<SchemePlan, string>({
      query: (planId) => ({
        url: `/admin/scheme-plans/${planId}/activate`,
        method: "POST",
        params: { planId },
        mockKey: "activatePlan",
      }),
      invalidatesTags: ["Plan"],
    }),
    deactivatePlan: builder.mutation<SchemePlan, string>({
      query: (planId) => ({
        url: `/admin/scheme-plans/${planId}/deactivate`,
        method: "POST",
        params: { planId },
        mockKey: "deactivatePlan",
      }),
      invalidatesTags: ["Plan"],
    }),
    duplicatePlan: builder.mutation<SchemePlan, string>({
      query: (planId) => ({
        url: `/admin/scheme-plans/${planId}/duplicate`,
        method: "POST",
        params: { planId },
        mockKey: "duplicatePlan",
      }),
      transformResponse: adaptPlanMutationResponse,
      invalidatesTags: ["Plan"],
    }),
    getSettingsBranding: builder.query<
      {
        logoUrl?: string;
        primaryColor?: string;
        secondaryColor?: string;
        appDisplayName?: string;
        previewUrls?: {
          appIcon?: string;
          receiptHeader?: string;
          passbookImage?: string;
        };
        audit?: { version?: number };
      },
      void
    >({
      query: () => ({
        url: "/admin/settings/branding",
        mockKey: "settingsBranding",
      }),
      transformResponse: adaptSettingsBranding,
      providesTags: ["Settings"],
    }),
    getSettingsProfile: builder.query<Record<string, any>, void>({
      query: () => ({
        url: "/admin/settings/profile",
        mockKey: "settingsProfile",
      }),
      transformResponse: adaptSettingsProfile,
      providesTags: ["Settings"],
    }),
    getSettingsOperations: builder.query<Record<string, any>, void>({
      query: () => ({
        url: "/admin/settings/operations",
        mockKey: "settingsOperations",
      }),
      transformResponse: adaptSettingsOperations,
      providesTags: ["Settings"],
    }),
    /** The admin bell: alerts this staff member may see, newest first, with the unread count. */
    getStaffNotifications: builder.query<StaffNotificationsPage, { cursor?: string; limit?: number } | void>({
      query: (params) => ({ url: "/admin/notifications", params: params ?? {}, mockKey: "staffNotifications" }),
      transformResponse: (raw) => {
        const items = contractPayload<StaffNotification[]>(raw as StaffNotification[]);
        const meta = contractMeta(raw) as { unread?: number; nextCursor?: string | null } | undefined;
        return { items: Array.isArray(items) ? items : [], unread: meta?.unread ?? 0, nextCursor: meta?.nextCursor ?? null };
      },
      providesTags: ["StaffNotification"],
    }),
    markStaffNotificationRead: builder.mutation<StaffNotification, string>({
      query: (id) => ({ url: `/admin/notifications/${id}/read`, method: "POST", body: {}, mockKey: "markStaffNotificationRead", mockParams: { id } }),
      invalidatesTags: ["StaffNotification"],
    }),
    markAllStaffNotificationsRead: builder.mutation<{ updated: number }, void>({
      query: () => ({ url: "/admin/notifications/read-all", method: "POST", body: {}, mockKey: "markAllStaffNotificationsRead" }),
      invalidatesTags: ["StaffNotification"],
    }),
    /** Custom branding theme for this jeweller's admin panel (`{ enabled: false }` when off). */
    getBrandingTheme: builder.query<TenantBrandingTheme, void>({
      query: () => ({ url: "/admin/branding/theme", mockKey: "brandingTheme" }),
      transformResponse: (raw) => contractPayload<TenantBrandingTheme>(raw as TenantBrandingTheme),
      providesTags: ["Settings"],
    }),
    getOnlinePaymentsSummary: builder.query<
      OnlinePaymentsSummary,
      { from?: string; to?: string; branchId?: string; gatewayAccountKey?: string } | void
    >({
      query: (params) => ({ url: "/admin/payments/online-summary", params: params ?? {}, mockKey: "onlinePaymentsSummary" }),
      transformResponse: (raw) => contractPayload<OnlinePaymentsSummary>(raw as OnlinePaymentsSummary),
      providesTags: ["Payment"],
    }),
    getOtpUsage: builder.query<OtpUsage, { from?: string; to?: string } | void>({
      query: (params) => ({ url: "/admin/settings/otp-usage", params: params ?? {}, mockKey: "otpUsage" }),
      transformResponse: (raw) => contractPayload<OtpUsage>(raw as OtpUsage),
      providesTags: ["Settings"],
    }),
    getOtpEvents: builder.query<OtpEventsPage, { mobile?: string; cursor?: string; limit?: number } | void>({
      query: (params) => ({ url: "/admin/settings/otp-usage/events", params: params ?? {}, mockKey: "otpEvents" }),
      transformResponse: (raw) => {
        const items = contractPayload<OtpEventRow[]>(raw as OtpEventRow[]);
        const meta = contractMeta(raw) as { nextCursor?: string | null } | undefined;
        return { items: Array.isArray(items) ? items : [], nextCursor: meta?.nextCursor ?? null };
      },
      providesTags: ["Settings"],
    }),
    getDataBackup: builder.query<DataBackupOverview, void>({
      query: () => ({ url: "/admin/settings/data-backup", mockKey: "dataBackup" }),
      transformResponse: (raw) => contractPayload<DataBackupOverview>(raw as DataBackupOverview),
      providesTags: ["Settings"],
    }),
    saveDataBackup: builder.mutation<DataBackupOverview, Pick<DataBackupSettings, "enabled" | "recipients" | "frequency">>({
      query: (body) => ({ url: "/admin/settings/data-backup", method: "PUT", body, mockKey: "saveDataBackup" }),
      transformResponse: (raw) => contractPayload<DataBackupOverview>(raw as DataBackupOverview),
      invalidatesTags: ["Settings"],
    }),
    runDataBackupNow: builder.mutation<{ runId: string; status: string }, void>({
      query: () => ({ url: "/admin/settings/data-backup/run-now", method: "POST", body: {}, mockKey: "runDataBackupNow" }),
      transformResponse: (raw) => contractPayload<{ runId: string; status: string }>(raw as { runId: string; status: string }),
      invalidatesTags: ["Settings"],
    }),
    downloadDataBackup: builder.mutation<{ url: string; fileName: string }, string>({
      query: (runId) => ({ url: `/admin/settings/data-backup/runs/${runId}/download`, method: "POST", body: {}, mockKey: "downloadDataBackup", mockParams: { runId } }),
      transformResponse: (raw) => contractPayload<{ url: string; fileName: string }>(raw as { url: string; fileName: string }),
    }),
    revokeDataBackupLink: builder.mutation<DataBackupRun, string>({
      query: (runId) => ({ url: `/admin/settings/data-backup/runs/${runId}/revoke-link`, method: "POST", body: {}, mockKey: "revokeDataBackupLink", mockParams: { runId } }),
      transformResponse: (raw) => contractPayload<DataBackupRun>(raw as DataBackupRun),
      invalidatesTags: ["Settings"],
    }),
    getSubscription: builder.query<Record<string, any>, void>({
      query: () => ({
        url: "/admin/subscription",
        mockKey: "subscription",
      }),
      transformResponse: adaptSubscription,
      providesTags: ["Settings"],
    }),
    getAvailablePlans: builder.query<Record<string, any>[], void>({
      query: () => ({
        url: "/admin/subscription/available-plans",
        mockKey: "availablePlans",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw);
        return Array.isArray(payload) ? payload : [];
      },
      providesTags: ["Settings"],
    }),
    getSubscriptionInvoices: builder.query<Record<string, any>[], void>({
      query: () => ({
        url: "/admin/subscription/invoices",
        mockKey: "subscriptionInvoices",
      }),
      transformResponse: adaptSubscriptionInvoices,
      providesTags: ["Settings"],
    }),
    downloadSubscriptionInvoice: builder.query<
      { blobUrl: string; filename: string },
      { invoiceId: string; filename?: string }
    >({
      async queryFn({ invoiceId, filename }) {
        const safeName =
          filename?.replace(/[^\w.-]+/g, "_") ?? `invoice-${invoiceId}.pdf`;
        if (env.useMocks) {
          const blob = (await mockRequest({
            mockKey: "downloadSubscriptionInvoice",
            params: { invoiceId },
          })) as Blob;
          return {
            data: { blobUrl: URL.createObjectURL(blob), filename: safeName },
          };
        }
        try {
          const blob = await fetchAuthorizedBlob(
            `/admin/subscription/invoices/${encodeURIComponent(invoiceId)}/pdf`,
          );
          return {
            data: { blobUrl: URL.createObjectURL(blob), filename: safeName },
          };
        } catch (error) {
          return { error: error as FetchBaseQueryError };
        }
      },
    }),
    requestSubscriptionUpgrade: builder.mutation<
      Record<string, unknown>,
      { targetTier: string; billingCycle?: string; note?: string }
    >({
      query: ({ targetTier, billingCycle, note }) => ({
        url: "/admin/subscription/upgrade-request",
        method: "POST",
        body: {
          targetTier,
          planTier: targetTier,
          billingCycle: billingCycle ?? "MONTHLY",
          note: note || undefined,
        },
        mockKey: "upgradeRequest",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      invalidatesTags: ["Settings"],
    }),
    getAccessSummary: builder.query<
      {
        activeStaff: number;
        staffLimit: number;
        staffUsed: number;
        branches: number;
        branchLimit: number;
        admins: number;
        sessions: number;
        suspended: number;
        planName?: string;
      },
      void
    >({
      query: () => ({ url: "/admin/access/summary", mockKey: "accessSummary" }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          activeStaff: number;
          staffLimit: number;
          staffUsed: number;
          branches: number;
          branchLimit: number;
          admins: number;
          sessions: number;
          suspended: number;
          planName?: string;
        },
    }),
    getAccess: builder.query<{ summary: Record<string, number> }, void>({
      query: () => ({ url: "/admin/staff", mockKey: "access" }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as any;
        if (payload?.summary && typeof payload.summary === "object") {
          return { summary: payload.summary as Record<string, number> };
        }
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.items)
            ? payload.items
            : [];
        const activeStaff = list.filter(
          (row: any) => (row.status ?? "ACTIVE") === "ACTIVE",
        ).length;
        return {
          summary: {
            activeStaff,
            staffLimit: Math.max(10, list.length),
            branches: 0,
            branchLimit: 5,
            admins: list.filter((row: any) =>
              ["TENANT_ADMIN", "TENANT_OWNER"].includes(String(row.role)),
            ).length,
            sessions: list.reduce(
              (sum: number, row: any) =>
                sum + Number(row.activeSessions ?? row.sessions ?? 0),
              0,
            ),
            suspended: list.filter((row: any) =>
              ["SUSPENDED", "INACTIVE"].includes(String(row.status)),
            ).length,
          },
        };
      },
      providesTags: ["Access"],
    }),
    getStaff: builder.query<
      ReturnType<typeof adaptStaffList>,
      ListQueryParams & { q?: string; branchId?: string; status?: string }
    >({
      query: (params) => ({
        url: "/admin/staff",
        params,
        mockKey: "staff",
      }),
      transformResponse: adaptStaffList,
      providesTags: ["Access"],
    }),
    getBranches: builder.query<
      ReturnType<typeof adaptBranchList>,
      ListQueryParams | void
    >({
      query: (params) => ({
        url: "/admin/branches",
        params: params ?? {},
        mockKey: "branches",
      }),
      transformResponse: adaptBranchList,
      providesTags: ["Access"],
    }),
    createStaff: builder.mutation<
      unknown,
      {
        name: string;
        mobile: string;
        password: string;
        role:
          | "BRANCH_STAFF"
          | "BRANCH_MANAGER"
          | "COLLECTION_AGENT"
          | "TENANT_ADMIN";
        branchId: string;
        scope?: "BRANCH" | "TENANT";
        mustChangePassword?: boolean;
      }
    >({
      query: ({
        name,
        mobile,
        password,
        role,
        branchId,
        scope,
        mustChangePassword,
      }) => ({
        url: "/admin/staff",
        method: "POST",
        body: {
          name,
          mobile,
          role,
          branchId,
          temporaryPassword: password,
          ...(scope ? { scope } : {}),
          ...(mustChangePassword != null
            ? { mustSetPassword: mustChangePassword }
            : {}),
        },
        mockKey: "createStaff",
      }),
      transformResponse: (raw) => contractPayload(raw) as any,
      invalidatesTags: ["Access"],
    }),
    createBranch: builder.mutation<
      unknown,
      {
        name: string;
        code: string;
        address?: { line1?: string; city?: string; pincode?: string };
        contactNumber?: string;
      }
    >({
      query: (body) => ({
        url: "/admin/branches",
        method: "POST",
        body: {
          name: body.name,
          code: body.code,
          mobile: body.contactNumber,
          address: [
            body.address?.line1,
            body.address?.city,
            body.address?.pincode,
          ]
            .filter(Boolean)
            .join(", "),
        },
        mockKey: "createBranch",
      }),
      transformResponse: (raw) => contractPayload(raw) as any,
      invalidatesTags: ["Access"],
    }),
    getStaffDetail: builder.query<Record<string, unknown>, string>({
      query: (staffId) => ({
        url: `/admin/staff/${staffId}`,
        params: { staffId },
        mockKey: "staffDetail",
      }),
      transformResponse: adaptStaffDetail,
      providesTags: (_r, _e, staffId) => [
        { type: "Access", id: `staff-${staffId}` },
      ],
    }),
    getStaffPerformanceSummary: builder.query<
      ReturnType<typeof adaptStaffPerformanceSummary>,
      { staffId: string; from?: string; to?: string }
    >({
      query: ({ staffId, from, to }) => ({
        url: `/admin/staff/${staffId}/performance/summary`,
        params: { staffId, from, to },
        mockKey: "staffPerformanceSummary",
      }),
      transformResponse: adaptStaffPerformanceSummary,
      providesTags: ["Report"],
    }),
    getStaffPerformanceSection: builder.query<
      import("@/src/types/staff-performance").StaffPerformanceSectionResult,
      {
        staffId: string;
        section: "collections" | "enrolments" | "handovers";
        from?: string;
        to?: string;
        cursor?: string;
        limit?: number;
      }
    >({
      query: ({ staffId, section, from, to, cursor, limit }) => ({
        url: `/admin/staff/${staffId}/performance/${section}`,
        params: { from, to, cursor, limit },
        mockKey: "staffPerformanceSection",
      }),
      transformResponse: (raw, _meta, arg) => {
        if (arg.section === "collections") {
          return adaptStaffPerformanceSection(raw, "collections");
        }
        if (arg.section === "enrolments") {
          return adaptStaffPerformanceSection(raw, "enrolments");
        }
        return adaptStaffPerformanceSection(raw, "handovers");
      },
      providesTags: ["Report"],
    }),
    patchStaff: builder.mutation<
      Record<string, unknown>,
      { staffId: string; body: Record<string, unknown> }
    >({
      query: ({ staffId, body }) => ({
        url: `/admin/staff/${staffId}`,
        method: "PATCH",
        params: { staffId },
        body,
        mockKey: "patchStaff",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      invalidatesTags: (_r, _e, { staffId }) => [
        "Access",
        { type: "Access", id: `staff-${staffId}` },
      ],
    }),
    activateStaff: builder.mutation<Record<string, unknown>, string>({
      query: (staffId) => ({
        url: `/admin/staff/${staffId}/activate`,
        method: "POST",
        params: { staffId },
        mockKey: "activateStaff",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      invalidatesTags: (_r, _e, staffId) => [
        "Access",
        { type: "Access", id: `staff-${staffId}` },
      ],
    }),
    deactivateStaff: builder.mutation<
      Record<string, unknown>,
      { staffId: string; reason?: string }
    >({
      query: ({ staffId, reason }) => ({
        url: `/admin/staff/${staffId}/deactivate`,
        method: "POST",
        params: { staffId },
        body: reason ? { reason } : {},
        mockKey: "deactivateStaff",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      invalidatesTags: (_r, _e, { staffId }) => [
        "Access",
        { type: "Access", id: `staff-${staffId}` },
      ],
    }),
    resetStaffPassword: builder.mutation<
      Record<string, unknown>,
      { staffId: string; mode?: string; temporaryPassword?: string }
    >({
      query: ({ staffId, ...body }) => ({
        url: `/admin/staff/${staffId}/reset-password`,
        method: "POST",
        params: { staffId },
        body,
        mockKey: "resetStaffPassword",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
    }),
    transferStaffBranch: builder.mutation<
      Record<string, unknown>,
      { staffId: string; branchId: string }
    >({
      query: ({ staffId, branchId }) => ({
        url: `/admin/staff/${staffId}/transfer-branch`,
        method: "POST",
        params: { staffId },
        body: { branchId },
        mockKey: "transferStaffBranch",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      invalidatesTags: (_r, _e, { staffId }) => [
        "Access",
        { type: "Access", id: `staff-${staffId}` },
      ],
    }),
    getBranchDetail: builder.query<Record<string, unknown>, string>({
      query: (branchId) => ({
        url: `/admin/branches/${branchId}`,
        params: { branchId },
        mockKey: "branchDetail",
      }),
      transformResponse: adaptBranchDetail,
      providesTags: (_r, _e, branchId) => [
        { type: "Access", id: `branch-${branchId}` },
      ],
    }),
    getBranchPerformanceSummary: builder.query<
      ReturnType<typeof adaptStaffPerformanceSummary>,
      { branchId: string; from?: string; to?: string }
    >({
      query: ({ branchId, from, to }) => ({
        url: `/admin/branches/${branchId}/performance/summary`,
        params: { from, to },
        mockKey: "branchPerformanceSummary",
      }),
      transformResponse: adaptStaffPerformanceSummary,
      providesTags: ["Report"],
    }),
    getBranchPerformanceSection: builder.query<
      import("@/src/types/staff-performance").StaffPerformanceSectionResult,
      {
        branchId: string;
        section: "collections" | "enrolments" | "handovers";
        from?: string;
        to?: string;
        cursor?: string;
        limit?: number;
      }
    >({
      query: ({ branchId, section, from, to, cursor, limit }) => ({
        url: `/admin/branches/${branchId}/performance/${section}`,
        params: { from, to, cursor, limit },
        mockKey: "branchPerformanceSection",
      }),
      transformResponse: (raw, _meta, arg) => {
        if (arg.section === "collections") {
          return adaptStaffPerformanceSection(raw, "collections");
        }
        if (arg.section === "enrolments") {
          return adaptStaffPerformanceSection(raw, "enrolments");
        }
        return adaptStaffPerformanceSection(raw, "handovers");
      },
      providesTags: ["Report"],
    }),
    patchBranch: builder.mutation<
      Record<string, unknown>,
      { branchId: string; body: Record<string, unknown> }
    >({
      query: ({ branchId, body }) => ({
        url: `/admin/branches/${branchId}`,
        method: "PATCH",
        params: { branchId },
        body,
        mockKey: "patchBranch",
      }),
      transformResponse: adaptBranchDetail,
      invalidatesTags: (_r, _e, { branchId }) => [
        "Access",
        { type: "Access", id: `branch-${branchId}` },
      ],
    }),
    activateBranch: builder.mutation<Record<string, unknown>, string>({
      query: (branchId) => ({
        url: `/admin/branches/${branchId}/activate`,
        method: "POST",
        params: { branchId },
        mockKey: "activateBranch",
      }),
      transformResponse: adaptBranchDetail,
      invalidatesTags: (_r, _e, branchId) => [
        "Access",
        { type: "Access", id: `branch-${branchId}` },
      ],
    }),
    deactivateBranch: builder.mutation<Record<string, unknown>, string>({
      query: (branchId) => ({
        url: `/admin/branches/${branchId}/deactivate`,
        method: "POST",
        params: { branchId },
        mockKey: "deactivateBranch",
      }),
      transformResponse: adaptBranchDetail,
      invalidatesTags: (_r, _e, branchId) => [
        "Access",
        { type: "Access", id: `branch-${branchId}` },
      ],
    }),
    getGrievances: builder.query<
      ReturnType<typeof adaptGrievanceList>,
      ListQueryParams & {
        q?: string;
        status?: string;
        priority?: string;
        overdueOnly?: boolean;
        includeSummary?: boolean;
      }
    >({
      query: (params) => ({
        url: "/admin/grievances",
        params: { includeSummary: true, ...params },
        mockKey: "grievances",
      }),
      transformResponse: adaptGrievanceList,
      providesTags: ["Grievance"],
    }),
    getGrievance: builder.query<
      ReturnType<typeof adaptGrievanceDetail>,
      string
    >({
      query: (id) => ({
        url: `/admin/grievances/${id}`,
        params: { id },
        mockKey: "grievanceDetail",
      }),
      transformResponse: adaptGrievanceDetail,
      providesTags: (_r, _e, id) => [{ type: "Grievance", id }],
    }),
    assignGrievance: builder.mutation<
      unknown,
      { id: string; assigneeId: string | null; expectedVersion: number }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/grievances/${id}/assign`,
        method: "POST",
        params: { id },
        body,
        mockKey: "grievanceAssign",
      }),
      invalidatesTags: ["Grievance"],
    }),
    postGrievanceMessage: builder.mutation<
      ReturnType<typeof adaptGrievanceDetail>,
      {
        id: string;
        messageType: "PUBLIC_REPLY" | "INTERNAL_NOTE";
        body: string;
        setStatus?: Grievance["status"];
        expectedVersion: number;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/grievances/${id}/messages`,
        method: "POST",
        params: { id },
        body,
        mockKey: "grievanceMessage",
      }),
      transformResponse: adaptGrievanceDetail,
      invalidatesTags: ["Grievance"],
    }),
    updateGrievanceStatus: builder.mutation<
      unknown,
      {
        id: string;
        status: Grievance["status"];
        resolutionCode?: string;
        resolutionSummary?: string;
        expectedVersion: number;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/grievances/${id}/status`,
        method: "POST",
        params: { id },
        body,
        mockKey: "grievanceStatus",
      }),
      invalidatesTags: ["Grievance"],
    }),
    updateGrievancePriority: builder.mutation<
      unknown,
      {
        id: string;
        priority: Grievance["priority"];
        reason?: string;
        expectedVersion: number;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/grievances/${id}/priority`,
        method: "POST",
        params: { id },
        body,
        mockKey: "grievancePriority",
      }),
      invalidatesTags: ["Grievance"],
    }),
    /** @deprecated use updateGrievanceStatus / assignGrievance */
    updateGrievance: builder.mutation<
      Grievance,
      { id: string; patch: Partial<Grievance> }
    >({
      query: ({ id, patch }) => ({
        url: `/admin/grievances/${id}/status`,
        method: "POST",
        params: { id },
        body: { ...patch, expectedVersion: patch.version ?? 1 },
        mockKey: "updateGrievance",
      }),
      invalidatesTags: ["Grievance"],
    }),
    previewPushBroadcastAudience: builder.mutation<
      { eligibleDevices: number; subscriptionCap: number | null },
      { audience: string; branchId?: string; customerIds?: string[] }
    >({
      query: (body) => ({
        url: "/admin/push/broadcasts/audience-preview",
        method: "POST",
        body,
        mockKey: "pushBroadcastAudiencePreview",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          eligibleDevices: number;
          subscriptionCap: number | null;
        },
    }),
    presignPushUpload: builder.mutation<
      {
        uploadId: string;
        uploadUrl: string;
        method: string;
        headers: Record<string, string>;
      },
      { fileName: string; contentType: string; sizeBytes: number }
    >({
      query: (body) => ({
        url: "/admin/push/uploads/presign",
        method: "POST",
        body: { ...body, purpose: "PUSH_BROADCAST_IMAGE" },
        mockKey: "presignPushUpload",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          uploadId: string;
          uploadUrl: string;
          method: string;
          headers: Record<string, string>;
        },
    }),
    completePushUpload: builder.mutation<
      { uploadId: string; status: string; viewUrl?: string },
      string
    >({
      query: (uploadId) => ({
        url: `/admin/push/uploads/${uploadId}/complete`,
        method: "POST",
        mockKey: "completePushUpload",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          uploadId: string;
          status: string;
          viewUrl?: string;
        },
    }),
    createPushBroadcast: builder.mutation<
      Record<string, unknown>,
      {
        title: string;
        body: string;
        deepLink?: string;
        imageUploadId?: string;
        audience: string;
        branchId?: string;
        customerIds?: string[];
      }
    >({
      query: (body) => ({
        url: "/admin/push/broadcasts",
        method: "POST",
        body,
        mockKey: "createPushBroadcast",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      invalidatesTags: ["Message"],
    }),
    getPushBroadcasts: builder.query<any, ListQueryParams | void>({
      query: (params) => ({
        url: "/admin/push/broadcasts",
        params: params ?? {},
        mockKey: "pushBroadcasts",
      }),
      transformResponse: (raw) => ({
        items: (contractPayload(raw) as any[]) ?? [],
        page: contractPage(raw),
        meta: contractMeta(raw),
      }),
      providesTags: ["Message"],
    }),
    patchSettingsProfile: builder.mutation<any, Record<string, unknown>>({
      query: (body) => ({
        url: "/admin/settings/profile",
        method: "PATCH",
        body,
        mockKey: "patchSettingsProfile",
      }),
      transformResponse: adaptSettingsProfile,
      invalidatesTags: ["Settings"],
    }),
    patchSettingsBranding: builder.mutation<any, Record<string, unknown>>({
      query: (body) => {
        const wire: Record<string, unknown> = { ...body };
        if (wire.secondaryColor != null) {
          wire.accentColor = wire.secondaryColor;
          delete wire.secondaryColor;
        }
        if (wire.appDisplayName != null) {
          wire.displayName = wire.appDisplayName;
          delete wire.appDisplayName;
        }
        return {
          url: "/admin/settings/branding",
          method: "PATCH",
          body: wire,
          mockKey: "patchSettingsBranding",
        };
      },
      transformResponse: adaptSettingsBranding,
      invalidatesTags: ["Settings"],
    }),
    patchSettingsOperations: builder.mutation<any, Record<string, unknown>>({
      query: (body) => ({
        url: "/admin/settings/operations",
        method: "PATCH",
        body,
        mockKey: "patchSettingsOperations",
      }),
      transformResponse: adaptSettingsOperations,
      invalidatesTags: ["Settings"],
    }),
    getEcommerceProducts: builder.query<
      { items: Record<string, any>[]; meta?: Record<string, unknown> },
      {
        includePricing?: boolean;
        status?: string;
        q?: string;
        limit?: number;
        cursor?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/ecommerce/products",
        params: params ?? {},
        mockKey: "ecommerceProducts",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as {
          items?: Record<string, unknown>[];
          meta?: Record<string, unknown>;
        };
        return {
          items: payload?.items ?? (Array.isArray(payload) ? payload : []),
          meta: payload?.meta,
        };
      },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceGoldRatesCurrent: builder.query<
      { rates: Record<string, any>[]; asOf?: string },
      "SILVER" | void
    >({
      query: (metal) => ({
        url: `/admin/ecommerce/${metal === "SILVER" ? "silver" : "gold"}-rates/current`,
        mockKey: metal === "SILVER" ? "ecommerceSilverRatesCurrent" : "ecommerceGoldRatesCurrent",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as {
          rates?: Record<string, unknown>[];
          asOf?: string;
        };
        return {
          rates: payload?.rates ?? [],
          asOf: payload?.asOf,
        };
      },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceGoldRatesHistory: builder.query<
      { items: Record<string, any>[]; meta?: Record<string, unknown> },
      Record<string, unknown> | void
    >({
      query: (options) => {
        const { metal, ...params } = options ?? {};
        return {
          url: `/admin/ecommerce/${metal === "SILVER" ? "silver" : "gold"}-rates/history`,
          params,
          mockKey: metal === "SILVER" ? "ecommerceSilverRatesHistory" : "ecommerceGoldRatesHistory",
        };
      },
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as {
          items?: Record<string, unknown>[];
        };
        return { items: payload?.items ?? [] };
      },
      providesTags: ["Ecommerce"],
    }),
    // ---- Advance ornament booking ----
    getEcommerceBookings: builder.query<
      { items: Record<string, any>[]; meta: { nextCursor: string | null; hasMore: boolean; limit: number } },
      Record<string, unknown> | void
    >({
      query: (params) => ({
        url: "/admin/ecommerce/bookings",
        params: params ?? {},
        mockKey: "ecommerceBookings",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw);
        const meta = contractMeta(raw) as { nextCursor?: string | null; hasMore?: boolean; limit?: number } | undefined;
        const items = Array.isArray(payload) ? payload : ((payload as { items?: unknown[] })?.items ?? []);
        return {
          items: items as Record<string, any>[],
          meta: { nextCursor: meta?.nextCursor ?? null, hasMore: Boolean(meta?.hasMore), limit: Number(meta?.limit ?? 20) },
        };
      },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceBooking: builder.query<Record<string, any>, string>({
      query: (bookingId) => ({
        url: `/admin/ecommerce/bookings/${encodeURIComponent(bookingId)}`,
        mockKey: "ecommerceBooking",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      providesTags: ["Ecommerce"],
    }),
    billEcommerceBooking: builder.mutation<
      Record<string, any>,
      { bookingId: string; actualGoldWeightMg?: number; weightReason?: string }
    >({
      query: ({ bookingId, actualGoldWeightMg, weightReason }) => ({
        url: `/admin/ecommerce/bookings/${encodeURIComponent(bookingId)}/bill`,
        method: "POST",
        body: actualGoldWeightMg != null ? { actualGoldWeightMg, weightReason } : {},
        mockKey: "billEcommerceBooking",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    requoteEcommerceBooking: builder.mutation<
      Record<string, any>,
      { bookingId: string; reason: string; actualGoldWeightMg?: number; weightReason?: string }
    >({
      query: ({ bookingId, reason, actualGoldWeightMg, weightReason }) => ({
        url: `/admin/ecommerce/bookings/${encodeURIComponent(bookingId)}/requote`,
        method: "POST",
        body: actualGoldWeightMg != null ? { reason, actualGoldWeightMg, weightReason } : { reason },
        mockKey: "requoteEcommerceBooking",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    cancelEcommerceBooking: builder.mutation<
      Record<string, any>,
      { bookingId: string; reason: string; waiveFee: boolean }
    >({
      query: ({ bookingId, reason, waiveFee }) => ({
        url: `/admin/ecommerce/bookings/${encodeURIComponent(bookingId)}/cancel`,
        method: "POST",
        body: { reason, waiveFee },
        mockKey: "cancelEcommerceBooking",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    recordEcommerceBookingManualRefund: builder.mutation<
      Record<string, any>,
      { bookingId: string; refundId: string; providerRefundReference: string; reason: string; evidenceNote: string }
    >({
      query: ({ bookingId, refundId, ...body }) => ({
        url: `/admin/ecommerce/bookings/${encodeURIComponent(bookingId)}/refunds/${encodeURIComponent(refundId)}/manual`,
        method: "POST",
        body,
        mockKey: "recordEcommerceBookingManualRefund",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    retryEcommerceBookingRefund: builder.mutation<
      Record<string, any>,
      { bookingId: string; refundId: string }
    >({
      query: ({ bookingId, refundId }) => ({
        url: `/admin/ecommerce/bookings/${encodeURIComponent(bookingId)}/refunds/${encodeURIComponent(refundId)}/retry`,
        method: "POST",
        mockKey: "retryEcommerceBookingRefund",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceBookingPolicies: builder.query<{ versions: Record<string, any>[] }, void>({
      query: () => ({ url: "/admin/ecommerce/booking-policies", mockKey: "ecommerceBookingPolicies" }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as { versions?: Record<string, any>[] };
        return { versions: payload?.versions ?? [] };
      },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceBookingPolicyAssignments: builder.query<{ assignments: Record<string, any>[] }, void>({
      query: () => ({ url: "/admin/ecommerce/booking-policy-assignments", mockKey: "ecommerceBookingPolicyAssignments" }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as { assignments?: Record<string, any>[] };
        return { assignments: payload?.assignments ?? [] };
      },
      providesTags: ["Ecommerce"],
    }),
    createEcommerceBookingPolicyDraft: builder.mutation<Record<string, any>, Record<string, unknown>>({
      query: (body) => ({
        url: "/admin/ecommerce/booking-policies",
        method: "POST",
        body,
        mockKey: "createEcommerceBookingPolicyDraft",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    publishEcommerceBookingPolicy: builder.mutation<Record<string, any>, { policyVersionId: string }>({
      query: ({ policyVersionId }) => ({
        url: `/admin/ecommerce/booking-policies/${encodeURIComponent(policyVersionId)}/publish`,
        method: "POST",
        mockKey: "publishEcommerceBookingPolicy",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    setEcommerceBookingPolicyAssignment: builder.mutation<Record<string, any>, Record<string, unknown>>({
      query: (body) => ({
        url: "/admin/ecommerce/booking-policy-assignments",
        method: "PUT",
        body,
        mockKey: "setEcommerceBookingPolicyAssignment",
      }),
      transformResponse: (raw) => (contractPayload(raw) as Record<string, any>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceTaxSettings: builder.query<Record<string, any>, void>({
      query: () => ({
        url: "/admin/ecommerce/tax-settings",
        mockKey: "ecommerceTaxSettings",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: ["Ecommerce"],
    }),
    getEcommerceProduct: builder.query<
      Record<string, any>,
      { productId: string }
    >({
      query: ({ productId }) => ({
        url: `/admin/ecommerce/products/${productId}`,
        mockKey: "ecommerceProduct",
        params: { productId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: (_r, _e, arg) => [{ type: "Ecommerce", id: arg.productId }],
    }),
    createEcommerceCategory: builder.mutation<
      Record<string, any>,
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/admin/ecommerce/categories",
        method: "POST",
        body,
        mockKey: "createEcommerceCategory",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    patchEcommerceCategory: builder.mutation<
      Record<string, any>,
      { categoryId: string; body: Record<string, unknown> }
    >({
      query: ({ categoryId, body }) => ({
        url: `/admin/ecommerce/categories/${categoryId}`,
        method: "PATCH",
        body,
        mockKey: "patchEcommerceCategory",
        params: { categoryId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    archiveEcommerceCategory: builder.mutation<
      Record<string, any>,
      { categoryId: string; expectedVersion: number }
    >({
      query: ({ categoryId, expectedVersion }) => ({
        url: `/admin/ecommerce/categories/${categoryId}/archive`,
        method: "POST",
        body: { expectedVersion },
        mockKey: "archiveEcommerceCategory",
        params: { categoryId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceBanners: builder.query<
      { items: Record<string, any>[]; meta?: Record<string, unknown> },
      {
        limit?: number;
        cursor?: string;
        status?: string;
        placement?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/ecommerce/banners",
        params: params ?? {},
        mockKey: "ecommerceBanners",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as {
          items?: Record<string, unknown>[];
          meta?: Record<string, unknown>;
        };
        return { items: payload?.items ?? [], meta: payload?.meta };
      },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceCategories: builder.query<
      { items: Record<string, any>[]; meta?: Record<string, unknown> },
      { limit?: number; cursor?: string; activeOnly?: boolean; q?: string } | void
    >({
      query: (params) => ({
        url: "/admin/ecommerce/categories",
        params: params ?? {},
        mockKey: "ecommerceCategories",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as {
          items?: Record<string, unknown>[];
          meta?: Record<string, unknown>;
        };
        return { items: payload?.items ?? [], meta: payload?.meta };
      },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceCategory: builder.query<
      Record<string, any>,
      { categoryId: string }
    >({
      query: ({ categoryId }) => ({
        url: `/admin/ecommerce/categories/${categoryId}`,
        mockKey: "ecommerceCategory",
        params: { categoryId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
    }),
    createEcommerceBanner: builder.mutation<
      Record<string, any>,
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/admin/ecommerce/banners",
        method: "POST",
        body,
        mockKey: "createEcommerceBanner",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    patchEcommerceBanner: builder.mutation<
      Record<string, any>,
      { bannerId: string; body: Record<string, unknown> }
    >({
      query: ({ bannerId, body }) => ({
        url: `/admin/ecommerce/banners/${bannerId}`,
        method: "PATCH",
        body,
        mockKey: "patchEcommerceBanner",
        params: { bannerId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    publishEcommerceBanner: builder.mutation<
      Record<string, any>,
      { bannerId: string; expectedVersion: number }
    >({
      query: ({ bannerId, expectedVersion }) => ({
        url: `/admin/ecommerce/banners/${bannerId}/publish`,
        method: "POST",
        body: { expectedVersion },
        mockKey: "publishEcommerceBanner",
        params: { bannerId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    unpublishEcommerceBanner: builder.mutation<
      Record<string, any>,
      { bannerId: string; expectedVersion: number }
    >({
      query: ({ bannerId, expectedVersion }) => ({
        url: `/admin/ecommerce/banners/${bannerId}/unpublish`,
        method: "POST",
        body: { expectedVersion },
        mockKey: "unpublishEcommerceBanner",
        params: { bannerId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    archiveEcommerceBanner: builder.mutation<
      Record<string, any>,
      { bannerId: string; expectedVersion: number }
    >({
      query: ({ bannerId, expectedVersion }) => ({
        url: `/admin/ecommerce/banners/${bannerId}/archive`,
        method: "POST",
        body: { expectedVersion },
        mockKey: "archiveEcommerceBanner",
        params: { bannerId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    createEcommerceProduct: builder.mutation<
      Record<string, any>,
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/admin/ecommerce/products",
        method: "POST",
        body,
        mockKey: "createEcommerceProduct",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    patchEcommerceProduct: builder.mutation<
      Record<string, any>,
      { productId: string; body: Record<string, unknown> }
    >({
      query: ({ productId, body }) => ({
        url: `/admin/ecommerce/products/${productId}`,
        method: "PATCH",
        body,
        mockKey: "patchEcommerceProduct",
        params: { productId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    publishEcommerceProduct: builder.mutation<
      Record<string, any>,
      {
        productId: string;
        expectedVersion: number;
        notification?: Record<string, unknown>;
        idempotencyKey?: string;
      }
    >({
      query: ({
        productId,
        expectedVersion,
        notification,
        idempotencyKey,
      }) => ({
        url: `/admin/ecommerce/products/${productId}/publish`,
        method: "POST",
        body: {
          expectedVersion,
          ...(notification ? { notification } : {}),
        },
        mockKey: "publishEcommerceProduct",
        params: { productId },
        ...(idempotencyKey
          ? { headers: { "X-Idempotency-Key": idempotencyKey } }
          : {}),
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    previewEcommerceProductPromotion: builder.mutation<
      Record<string, any>,
      { productId: string; body?: Record<string, unknown> }
    >({
      query: ({ productId, body = {} }) => ({
        url: `/admin/ecommerce/products/${productId}/notifications/preview`,
        method: "POST",
        body,
        mockKey: "previewEcommerceProductPromotion",
        params: { productId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
    }),
    sendEcommerceProductPromotion: builder.mutation<
      Record<string, any>,
      {
        productId: string;
        body: Record<string, unknown>;
        idempotencyKey: string;
      }
    >({
      query: ({ productId, body, idempotencyKey }) => ({
        url: `/admin/ecommerce/products/${productId}/notifications`,
        method: "POST",
        body,
        mockKey: "sendEcommerceProductPromotion",
        params: { productId },
        headers: { "X-Idempotency-Key": idempotencyKey },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    previewEcommerceCategoryPromotion: builder.mutation<
      Record<string, any>,
      { categoryId: string; body?: Record<string, unknown> }
    >({
      query: ({ categoryId, body = {} }) => ({
        url: `/admin/ecommerce/categories/${categoryId}/notifications/preview`,
        method: "POST",
        body,
        mockKey: "previewEcommerceCategoryPromotion",
        params: { categoryId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
    }),
    sendEcommerceCategoryPromotion: builder.mutation<
      Record<string, any>,
      {
        categoryId: string;
        body: Record<string, unknown>;
        idempotencyKey: string;
      }
    >({
      query: ({ categoryId, body, idempotencyKey }) => ({
        url: `/admin/ecommerce/categories/${categoryId}/notifications`,
        method: "POST",
        body,
        mockKey: "sendEcommerceCategoryPromotion",
        params: { categoryId },
        headers: { "X-Idempotency-Key": idempotencyKey },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommercePromotionCampaigns: builder.query<
      Record<string, any>,
      {
        productId?: string;
        categoryId?: string;
        cursor?: string;
        limit?: number;
      }
    >({
      query: (params) => ({
        url: "/admin/ecommerce/notifications",
        mockKey: "getEcommercePromotionCampaigns",
        params,
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: ["Ecommerce"],
    }),
    getEcommercePromotionCampaign: builder.query<
      Record<string, any>,
      { campaignId: string }
    >({
      query: ({ campaignId }) => ({
        url: `/admin/ecommerce/notifications/${campaignId}`,
        mockKey: "getEcommercePromotionCampaign",
        params: { campaignId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
    }),
    archiveEcommerceProduct: builder.mutation<
      Record<string, any>,
      { productId: string; expectedVersion: number }
    >({
      query: ({ productId, expectedVersion }) => ({
        url: `/admin/ecommerce/products/${productId}/archive`,
        method: "POST",
        body: { expectedVersion },
        mockKey: "archiveEcommerceProduct",
        params: { productId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    previewEcommerceProductPrice: builder.query<
      Record<string, any>,
      { productId: string }
    >({
      query: ({ productId }) => ({
        url: `/admin/ecommerce/products/${productId}/price-preview`,
        mockKey: "ecommerceProductPricePreview",
        params: { productId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
    }),
    setEcommerceGoldRate: builder.mutation<
      Record<string, any>,
      Record<string, unknown>
    >({
      query: ({ metal, ...body }) => ({
        url: `/admin/ecommerce/${metal === "SILVER" ? "silver" : "gold"}-rates`,
        method: "POST",
        body,
        mockKey: metal === "SILVER" ? "setEcommerceSilverRate" : "setEcommerceGoldRate",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    putEcommerceTaxSettings: builder.mutation<
      Record<string, any>,
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/admin/ecommerce/tax-settings",
        method: "PUT",
        body,
        mockKey: "putEcommerceTaxSettings",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceInventory: builder.query<
      { items: Record<string, any>[]; totalProducts?: number; truncated: boolean },
      { q?: string; limit?: number } | void
    >({
      query: (params) => ({
        url: "/admin/ecommerce/inventory",
        params: params ?? {},
        mockKey: "ecommerceInventory",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw) as {
          items?: Record<string, unknown>[];
          totalProducts?: number;
          truncated?: boolean;
        };
        return {
          items: payload?.items ?? [],
          totalProducts: payload?.totalProducts,
          truncated: Boolean(payload?.truncated),
        };
      },
      providesTags: ["Ecommerce"],
    }),
    patchEcommerceInventoryProduct: builder.mutation<
      Record<string, any>,
      { productId: string; body: Record<string, unknown> }
    >({
      query: ({ productId, body }) => ({
        url: `/admin/ecommerce/inventory/${productId}`,
        method: "PATCH",
        body,
        mockKey: "patchEcommerceInventory",
        params: { productId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    adjustEcommerceInventoryProduct: builder.mutation<
      Record<string, any>,
      { productId: string; body: Record<string, unknown> }
    >({
      query: ({ productId, body }) => ({
        url: `/admin/ecommerce/inventory/${productId}/adjust`,
        method: "POST",
        body,
        mockKey: "adjustEcommerceInventory",
        params: { productId },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceFulfilmentSettings: builder.query<Record<string, any>, void>({
      query: () => ({
        url: "/admin/ecommerce/fulfilment-settings",
        mockKey: "ecommerceFulfilmentSettings",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: ["Ecommerce"],
    }),
    putEcommerceFulfilmentSettings: builder.mutation<
      Record<string, any>,
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/admin/ecommerce/fulfilment-settings",
        method: "PUT",
        body,
        mockKey: "putEcommerceFulfilmentSettings",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceOrders: builder.query<
      {
        items: import("@/src/types/ecommerce-order").EcommerceOrderListItem[];
        meta: import("@/src/types/ecommerce-order").EcommerceOrdersListMeta;
      },
      | import("@/src/lib/ecommerce-orders-list-filters.types").EcommerceOrdersListQueryParams
      | void
    >({
      query: (params) => ({
        url: "/admin/ecommerce/orders",
        params: params ?? {},
        mockKey: "ecommerceOrders",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload(raw);
        const meta = contractMeta(
          raw,
        ) as import("@/src/types/ecommerce-order").EcommerceOrdersListMeta;
        const items = Array.isArray(payload)
          ? payload
          : ((payload as { items?: unknown[] })?.items ?? []);
        return {
          items:
            items as import("@/src/types/ecommerce-order").EcommerceOrderListItem[],
          meta: {
            nextCursor: meta?.nextCursor ?? null,
            hasMore: Boolean(meta?.hasMore),
            limit: Number(meta?.limit ?? 25),
            totalCount: meta?.totalCount,
            totalCountCapped: meta?.totalCountCapped,
            sort: meta?.sort,
          },
        };
      },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceWorkspaceSummary: builder.query<
      import("@/src/types/ecommerce-order").EcommerceWorkspaceSummary,
      { from?: string; to?: string; period?: string } | void
    >({
      query: (params) => ({
        url: "/admin/ecommerce/summary",
        params: params ?? {},
        mockKey: "ecommerceWorkspaceSummary",
      }),
      transformResponse: (raw) =>
        (contractPayload(
          raw,
        ) as import("@/src/types/ecommerce-order").EcommerceWorkspaceSummary) ??
        ({} as import("@/src/types/ecommerce-order").EcommerceWorkspaceSummary),
      providesTags: ["Ecommerce"],
    }),
    getDigitalMetalsCapability: builder.query<
      import("@/src/lib/digital-metals-entitlement").DigitalMetalsServerAccessState,
      void
    >({
      query: () => ({
        url: "/admin/digital-metals/capability",
        mockKey: "digitalMetalsCapability",
      }),
      transformResponse: (raw) =>
        (contractPayload(
          raw,
        ) as import("@/src/lib/digital-metals-entitlement").DigitalMetalsServerAccessState) ??
        ({} as import("@/src/lib/digital-metals-entitlement").DigitalMetalsServerAccessState),
      providesTags: ["DigitalMetals", "Settings"],
    }),
    getDigitalMetalsWorkspace: builder.query<
      {
        phase: number;
        workspaceLive: boolean;
        title: string;
        message: string;
        capability?: import("@/src/lib/digital-metals-entitlement").DigitalMetalsServerAccessState;
      },
      void
    >({
      query: () => ({
        url: "/admin/digital-metals/workspace",
        mockKey: "digitalMetalsWorkspace",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          phase: number;
          workspaceLive: boolean;
          title: string;
          message: string;
          capability?: import("@/src/lib/digital-metals-entitlement").DigitalMetalsServerAccessState;
        }) ?? {
          phase: 1,
          workspaceLive: false,
          title: "Digital Gold & Silver",
          message: "",
        },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsSettings: builder.query<
      Record<string, unknown>,
      { metal: string; finenessPpm: number }
    >({
      query: ({ metal, finenessPpm }) => ({
        url: "/admin/digital-metals/settings",
        params: { metal, finenessPpm },
        mockKey: "digitalMetalsSettings",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: ["DigitalMetals"],
    }),
    patchDigitalMetalsSettings: builder.mutation<
      Record<string, unknown>,
      Record<string, unknown> & { idempotencyKey: string }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/digital-metals/settings",
        method: "PATCH",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "patchDigitalMetalsSettings",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsRatesCurrent: builder.query<
      Record<string, unknown>,
      { metal: string; finenessPpm: number }
    >({
      query: ({ metal, finenessPpm }) => ({
        url: "/admin/digital-metals/rates/current",
        params: { metal, finenessPpm },
        mockKey: "digitalMetalsRatesCurrent",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsRatesHistory: builder.query<
      { items: Record<string, unknown>[] },
      { metal: string; finenessPpm: number; limit?: number }
    >({
      query: ({ metal, finenessPpm, limit }) => ({
        url: "/admin/digital-metals/rates/history",
        params: { metal, finenessPpm, limit },
        mockKey: "digitalMetalsRatesHistory",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: ["DigitalMetals"],
    }),
    publishDigitalMetalsRate: builder.mutation<
      Record<string, unknown>,
      Record<string, unknown> & { idempotencyKey: string }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/digital-metals/rates/publish",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "publishDigitalMetalsRate",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["DigitalMetals"],
    }),
    previewDigitalMetalsQuote: builder.mutation<
      Record<string, unknown>,
      Record<string, unknown> & { idempotencyKey: string }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/digital-metals/quotes/preview",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "previewDigitalMetalsQuote",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
    }),
    setDigitalMetalsTenantPause: builder.mutation<
      { digitalMetalsPaused: boolean; reason: string | null },
      { pause: boolean; reason?: string; idempotencyKey: string }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/digital-metals/operations/pause",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "digitalMetalsTenantPause",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          digitalMetalsPaused: boolean;
          reason: string | null;
        }) ?? {
          digitalMetalsPaused: false,
          reason: null,
        },
      invalidatesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsOperationsWorkQueue: builder.query<
      {
        generatedAt: string;
        summary: {
          outboxPending: number;
          outboxFailed: number;
          outboxLeaseStale: number;
          documentsRetryable: number;
        };
        items: {
          id: string;
          kind: string;
          topic?: string;
          docType?: string;
          status: string;
          ageMs: number | null;
          lastError: string | null;
          safeActions: string[];
        }[];
        notes: string[];
      },
      void
    >({
      query: () => ({
        url: "/admin/digital-metals/operations/work-queue",
        mockKey: "digitalMetalsOperationsWorkQueue",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          generatedAt: string;
          summary: {
            outboxPending: number;
            outboxFailed: number;
            outboxLeaseStale: number;
            documentsRetryable: number;
          };
          items: {
            id: string;
            kind: string;
            topic?: string;
            docType?: string;
            status: string;
            ageMs: number | null;
            lastError: string | null;
            safeActions: string[];
          }[];
          notes: string[];
        }) ?? {
          generatedAt: new Date().toISOString(),
          summary: {
            outboxPending: 0,
            outboxFailed: 0,
            outboxLeaseStale: 0,
            documentsRetryable: 0,
          },
          items: [],
          notes: [],
        },
      providesTags: [{ type: "DigitalMetals", id: "operations-work-queue" }],
    }),
    retryDigitalMetalsOutboxEvent: builder.mutation<
      { eventId: string; topic: string },
      { eventId: string; idempotencyKey: string }
    >({
      query: ({ eventId, idempotencyKey }) => ({
        url: `/admin/digital-metals/operations/outbox/${encodeURIComponent(eventId)}/retry`,
        method: "POST",
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "retryDigitalMetalsOutboxEvent",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { eventId: string; topic: string }) ?? {
          eventId: "",
          topic: "",
        },
      invalidatesTags: [{ type: "DigitalMetals", id: "operations-work-queue" }],
    }),
    retryDigitalMetalsDocumentFromOps: builder.mutation<
      { artifact: { id: string; status: string } },
      { artifactId: string; idempotencyKey: string }
    >({
      query: ({ artifactId, idempotencyKey }) => ({
        url: `/admin/digital-metals/operations/documents/${encodeURIComponent(artifactId)}/retry`,
        method: "POST",
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "retryDigitalMetalsDocumentFromOps",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          artifact: { id: string; status: string };
        }) ?? {
          artifact: { id: "", status: "PENDING" },
        },
      invalidatesTags: [{ type: "DigitalMetals", id: "operations-work-queue" }],
    }),
    getDigitalMetalsCustomerWallets: builder.query<
      {
        items: {
          id: string;
          metal: string;
          finenessPpm: number;
          heldUg: string;
          reservedUg: string;
          availableUg: string;
          pendingBuyUg: string;
        }[];
      },
      string
    >({
      query: (customerId) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/wallets`,
        mockKey: "digitalMetalsCustomerWallets",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: {
            id: string;
            metal: string;
            finenessPpm: number;
            heldUg: string;
            reservedUg: string;
            availableUg: string;
            pendingBuyUg: string;
          }[];
        }) ?? {
          items: [],
        },
      providesTags: (_r, _e, customerId) => [
        { type: "DigitalMetals", id: `wallets-${customerId}` },
      ],
    }),
    /* ── Counter trades & summaries ── */
    getDigitalMetalsCustomerSummary: builder.query<CustomerDigitalMetalsSummary, string>({
      query: (customerId) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/summary`,
        mockKey: "digitalMetalsCustomerSummary",
      }),
      transformResponse: (raw) => contractPayload(raw) as CustomerDigitalMetalsSummary,
      providesTags: (_r, _e, customerId) => [{ type: "DigitalMetals", id: `summary-${customerId}` }],
    }),
    getDigitalMetalsDashboardSummary: builder.query<
      DigitalMetalsDashboardSummary,
      { period?: string; from?: string; to?: string; branchId?: string } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/dashboard-summary",
        params: params ?? {},
        mockKey: "digitalMetalsDashboardSummary",
      }),
      transformResponse: (raw) => contractPayload(raw) as DigitalMetalsDashboardSummary,
      providesTags: [{ type: "DigitalMetals", id: "dashboard-summary" }],
    }),
    getDigitalMetalsWalletTotals: builder.query<
      {
        scope: { branchId: string | null };
        computedAt: string;
        dataFreshThrough: string | null;
        lines: Array<{
          metal: string;
          finenessPpm: number;
          heldUg: string;
          reservedUg: string;
          availableUg: string;
          customers: number;
        }>;
      },
      { branchId?: string } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/dashboard/wallet-totals",
        params: params ?? {},
        mockKey: "digitalMetalsWalletTotals",
      }),
      transformResponse: (raw) => contractPayload(raw) as {
        scope: { branchId: string | null };
        computedAt: string;
        dataFreshThrough: string | null;
        lines: Array<{
          metal: string;
          finenessPpm: number;
          heldUg: string;
          reservedUg: string;
          availableUg: string;
          customers: number;
        }>;
      },
      providesTags: [{ type: "DigitalMetals", id: "wallet-totals" }],
    }),
    createDigitalMetalsCounterBuyQuote: builder.mutation<
      DmCounterQuote,
      {
        customerId: string;
        metal: DmMetal;
        finenessPpm: number;
        inputMode: "BUDGET_INR" | "QUANTITY_UG";
        budgetPaise?: number;
        quantityUg?: number;
      }
    >({
      query: ({ customerId, ...body }) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/counter/buy-quote`,
        method: "POST",
        body,
        mockKey: "digitalMetalsCounterBuyQuote",
      }),
      transformResponse: (raw) => contractPayload(raw) as DmCounterQuote,
    }),
    placeDigitalMetalsCounterBuy: builder.mutation<
      { order: Record<string, unknown>; cashCustody: "STAFF" | "OWNER" | null },
      {
        customerId: string;
        idempotencyKey: string;
        quoteId: string;
        paymentMode: CounterPaymentMode;
        paymentReference?: string;
        note?: string;
      }
    >({
      query: ({ customerId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/counter/buy`,
        method: "POST",
        body: { ...body, customerConsent: true },
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "digitalMetalsCounterBuy",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as { order: Record<string, unknown>; cashCustody: "STAFF" | "OWNER" | null },
      invalidatesTags: ["DigitalMetals", "Cash", "Customer"],
    }),
    createDigitalMetalsCounterSellQuote: builder.mutation<
      DmCounterQuote,
      { customerId: string; metal: DmMetal; finenessPpm: number; quantityUg: number }
    >({
      query: ({ customerId, ...body }) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/counter/sell-quote`,
        method: "POST",
        body,
        mockKey: "digitalMetalsCounterSellQuote",
      }),
      transformResponse: (raw) => contractPayload(raw) as DmCounterQuote,
    }),
    placeDigitalMetalsCounterSell: builder.mutation<
      { order: Record<string, unknown> },
      {
        customerId: string;
        idempotencyKey: string;
        quoteId: string;
        payoutMethod: "BANK" | "CASH";
        bankDestinationId?: string;
        note?: string;
      }
    >({
      query: ({ customerId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/counter/sell`,
        method: "POST",
        body: { ...body, customerConsent: true },
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "digitalMetalsCounterSell",
      }),
      transformResponse: (raw) => contractPayload(raw) as { order: Record<string, unknown> },
      invalidatesTags: ["DigitalMetals", "Customer"],
    }),
    recordDigitalMetalsSellCashPayout: builder.mutation<
      {
        order: Record<string, unknown>;
        payable: { id: string; amountPaise: number; outstandingPaise: number; status: string; settledAt: string | null };
        alreadyPaid: boolean;
        cashCustody: "STAFF" | "OWNER";
      },
      { orderId: string; idempotencyKey: string; receiptNote?: string }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/sell-orders/${encodeURIComponent(orderId)}/cash-payout`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "digitalMetalsSellCashPayout",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          order: Record<string, unknown>;
          payable: { id: string; amountPaise: number; outstandingPaise: number; status: string; settledAt: string | null };
          alreadyPaid: boolean;
          cashCustody: "STAFF" | "OWNER";
        },
      invalidatesTags: ["DigitalMetals", "Cash"],
    }),
    getCustomerEcommerceSummary: builder.query<CustomerEcommerceSummary, string>({
      query: (customerId) => ({
        url: `/admin/customers/${encodeURIComponent(customerId)}/ecommerce/summary`,
        mockKey: "customerEcommerceSummary",
      }),
      transformResponse: (raw) => contractPayload(raw) as CustomerEcommerceSummary,
      providesTags: (_r, _e, customerId) => [{ type: "Ecommerce", id: `customer-summary-${customerId}` }],
    }),
    getCustomerCounterOrderOptions: builder.query<CounterOrderOptions, string>({
      query: (customerId) => ({
        url: `/admin/customers/${encodeURIComponent(customerId)}/ecommerce/counter/options`,
        mockKey: "customerCounterOrderOptions",
      }),
      transformResponse: (raw) => contractPayload(raw) as CounterOrderOptions,
    }),
    createCustomerCounterOrderQuote: builder.mutation<
      CounterOrderQuote,
      {
        customerId: string;
        lines: { productId: string; quantity: number }[];
        fulfilmentMode: "BRANCH_PICKUP" | "DELIVERY";
        pickupBranchId?: string;
        addressId?: string;
      }
    >({
      query: ({ customerId, ...body }) => ({
        url: `/admin/customers/${encodeURIComponent(customerId)}/ecommerce/counter/quote`,
        method: "POST",
        body,
        mockKey: "customerCounterOrderQuote",
      }),
      transformResponse: (raw) => contractPayload(raw) as CounterOrderQuote,
    }),
    placeCustomerCounterOrder: builder.mutation<
      { order: Record<string, unknown>; cashCustody: "STAFF" | "OWNER" | null },
      {
        customerId: string;
        idempotencyKey: string;
        quoteId: string;
        paymentMode: CounterPaymentMode;
        paymentReference?: string;
        note?: string;
      }
    >({
      query: ({ customerId, idempotencyKey, ...body }) => ({
        url: `/admin/customers/${encodeURIComponent(customerId)}/ecommerce/counter/orders`,
        method: "POST",
        body: { ...body, customerConsent: true },
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "customerCounterOrder",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as { order: Record<string, unknown>; cashCustody: "STAFF" | "OWNER" | null },
      invalidatesTags: ["Ecommerce", "Cash", "Customer"],
    }),
    getDigitalMetalsCustomerPassbook: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      { customerId: string; cursor?: string; limit?: number }
    >({
      query: ({ customerId, ...params }) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/passbook`,
        params,
        mockKey: "digitalMetalsCustomerPassbook",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? {
          items: [],
        },
      providesTags: (_r, _e, { customerId }) => [
        { type: "DigitalMetals", id: `passbook-${customerId}` },
      ],
    }),
    getDigitalMetalsBuyOrders: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      {
        customerId?: string;
        status?: string;
        metal?: string;
        from?: string;
        to?: string;
        limit?: number;
        cursor?: string;
        q?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/buy-orders",
        params: params ?? {},
        mockKey: "digitalMetalsBuyOrders",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? { items: [] },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsBuyOrdersSummary: builder.query<
      {
        period?: { from?: string | null; to?: string | null };
        placedCount: number;
        creditedCount: number;
        collected: { amountPaise: number; amountDisplay: string };
        paymentPendingCount: number;
        needsAttentionCount: number;
        goldCreditedUg: string;
        silverCreditedUg: string;
      },
      { metal?: string; from?: string; to?: string } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/buy-orders-summary",
        params: params ?? {},
        mockKey: "digitalMetalsBuyOrdersSummary",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          period?: { from?: string | null; to?: string | null };
          placedCount: number;
          creditedCount: number;
          collected: { amountPaise: number; amountDisplay: string };
          paymentPendingCount: number;
          needsAttentionCount: number;
          goldCreditedUg: string;
          silverCreditedUg: string;
        }) ?? {
          placedCount: 0,
          creditedCount: 0,
          collected: { amountPaise: 0, amountDisplay: "₹0" },
          paymentPendingCount: 0,
          needsAttentionCount: 0,
          goldCreditedUg: "0",
          silverCreditedUg: "0",
        },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsBuyOrder: builder.query<Record<string, unknown>, string>({
      query: (orderId) => ({
        url: `/admin/digital-metals/buy-orders/${encodeURIComponent(orderId)}`,
        mockKey: "digitalMetalsBuyOrderDetail",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: (_r, _e, id) => [
        { type: "DigitalMetals", id: `buy-${id}` },
      ],
    }),
    getDigitalMetalsPaymentExceptions: builder.query<
      { items: Record<string, unknown>[] },
      void
    >({
      query: () => ({
        url: "/admin/digital-metals/payment-exceptions",
        mockKey: "digitalMetalsPaymentExceptions",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsSellOrders: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      {
        status?: string;
        customerId?: string;
        metal?: string;
        from?: string;
        to?: string;
        limit?: number;
        cursor?: string;
        q?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/sell-orders",
        params: params ?? {},
        mockKey: "digitalMetalsSellOrders",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? { items: [] },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsSellOrdersSummary: builder.query<
      {
        period?: { from?: string | null; to?: string | null };
        placedCount: number;
        paidCount: number;
        paid: { amountPaise: number; amountDisplay: string };
        paymentPendingCount: number;
        paymentPending: { amountPaise: number; amountDisplay: string };
        settlement: { amountPaise: number; amountDisplay: string };
      },
      { metal?: string; from?: string; to?: string } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/sell-orders-summary",
        params: params ?? {},
        mockKey: "digitalMetalsSellOrdersSummary",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          period?: { from?: string | null; to?: string | null };
          placedCount: number;
          paidCount: number;
          paid: { amountPaise: number; amountDisplay: string };
          paymentPendingCount: number;
          paymentPending: { amountPaise: number; amountDisplay: string };
          settlement: { amountPaise: number; amountDisplay: string };
        }) ?? {
          placedCount: 0,
          paidCount: 0,
          paid: { amountPaise: 0, amountDisplay: "₹0" },
          paymentPendingCount: 0,
          paymentPending: { amountPaise: 0, amountDisplay: "₹0" },
          settlement: { amountPaise: 0, amountDisplay: "₹0" },
        },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsSellOrder: builder.query<Record<string, unknown>, string>({
      query: (orderId) => ({
        url: `/admin/digital-metals/sell-orders/${encodeURIComponent(orderId)}`,
        mockKey: "digitalMetalsSellOrderDetail",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: (_r, _e, id) => [
        { type: "DigitalMetals", id: `sell-${id}` },
      ],
    }),
    approveDigitalMetalsSellOrder: builder.mutation<
      Record<string, unknown>,
      { orderId: string; expectedVersion?: number }
    >({
      query: ({ orderId, ...body }) => ({
        url: `/admin/digital-metals/sell-orders/${encodeURIComponent(orderId)}/accept`,
        method: "POST",
        body,
        mockKey: "approveDigitalMetalsSellOrder",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    recordDigitalMetalsSellPayment: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        expectedVersion: number;
        amountPaise: number;
        settlementDate: string;
        bankReference: string;
        evidenceUploadIds: string[];
        staffAttestation: true;
        idempotencyKey: string;
      }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/sell-orders/${encodeURIComponent(orderId)}/record-payment`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "recordDigitalMetalsSellPayment",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsPayables: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      {
        status?: string;
        customerId?: string;
        limit?: number;
        cursor?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/payables",
        params: params ?? {},
        mockKey: "digitalMetalsPayables",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? { items: [] },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsPayouts: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      {
        status?: string;
        payableId?: string;
        customerId?: string;
        limit?: number;
        cursor?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/payouts",
        params: params ?? {},
        mockKey: "digitalMetalsPayouts",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? { items: [] },
      providesTags: ["DigitalMetals"],
    }),
    createDigitalMetalsPayout: builder.mutation<
      Record<string, unknown>,
      { payableId: string; amountPaise?: number; evidenceUploadIds?: string[] }
    >({
      query: (body) => ({
        url: "/admin/digital-metals/payouts",
        method: "POST",
        body,
        mockKey: "createDigitalMetalsPayout",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    approveDigitalMetalsPayout: builder.mutation<
      Record<string, unknown>,
      string
    >({
      query: (payoutId) => ({
        url: `/admin/digital-metals/payouts/${encodeURIComponent(payoutId)}/approve`,
        method: "POST",
        body: {},
        mockKey: "approveDigitalMetalsPayout",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsPayout: builder.query<
      { payout: Record<string, unknown>; payable: Record<string, unknown> },
      string
    >({
      query: (payoutId) => ({
        url: `/admin/digital-metals/payouts/${encodeURIComponent(payoutId)}`,
        mockKey: "digitalMetalsPayoutDetail",
      }),
      providesTags: (_r, _e, id) => [
        { type: "DigitalMetals", id: `payout-${id}` },
      ],
    }),
    submitDigitalMetalsPayout: builder.mutation<
      Record<string, unknown>,
      { payoutId: string; bankReference: string; idempotencyKey: string }
    >({
      query: ({ payoutId, bankReference, idempotencyKey }) => ({
        url: `/admin/digital-metals/payouts/${encodeURIComponent(payoutId)}/submit`,
        method: "POST",
        body: { bankReference },
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "submitDigitalMetalsPayout",
      }),
      invalidatesTags: (_r, _e, { payoutId }) => [
        "DigitalMetals",
        { type: "DigitalMetals", id: `payout-${payoutId}` },
      ],
    }),
    recordDigitalMetalsPayoutSettlement: builder.mutation<
      Record<string, unknown>,
      {
        payoutId: string;
        settlementDate: string;
        bankReference: string;
        evidenceUploadIds: string[];
        approverAttestation: boolean;
        idempotencyKey: string;
      }
    >({
      query: ({ payoutId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/payouts/${encodeURIComponent(payoutId)}/record-settlement`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "recordDigitalMetalsPayoutSettlement",
      }),
      invalidatesTags: (_r, _e, { payoutId }) => [
        "DigitalMetals",
        { type: "DigitalMetals", id: `payout-${payoutId}` },
      ],
    }),
    recordDigitalMetalsPayoutFailure: builder.mutation<
      Record<string, unknown>,
      {
        payoutId: string;
        reason: string;
        evidenceUploadIds: string[];
        idempotencyKey: string;
      }
    >({
      query: ({ payoutId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/payouts/${encodeURIComponent(payoutId)}/record-failure`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "recordDigitalMetalsPayoutFailure",
      }),
      invalidatesTags: (_r, _e, { payoutId }) => [
        "DigitalMetals",
        { type: "DigitalMetals", id: `payout-${payoutId}` },
      ],
    }),
    markDigitalMetalsPayoutUnknown: builder.mutation<
      Record<string, unknown>,
      { payoutId: string; reason?: string; idempotencyKey: string }
    >({
      query: ({ payoutId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/payouts/${encodeURIComponent(payoutId)}/mark-unknown`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "markDigitalMetalsPayoutUnknown",
      }),
      invalidatesTags: (_r, _e, { payoutId }) => [
        "DigitalMetals",
        { type: "DigitalMetals", id: `payout-${payoutId}` },
      ],
    }),
    resolveDigitalMetalsPayoutUnknown: builder.mutation<
      Record<string, unknown>,
      {
        payoutId: string;
        outcome: "FAILED" | "SETTLED";
        resolutionNote: string;
        evidenceUploadIds: string[];
        idempotencyKey: string;
        settlementDate?: string;
        bankReference?: string;
        approverAttestation?: boolean;
      }
    >({
      query: ({ payoutId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/payouts/${encodeURIComponent(payoutId)}/resolve-unknown`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "resolveDigitalMetalsPayoutUnknown",
      }),
      invalidatesTags: (_r, _e, { payoutId }) => [
        "DigitalMetals",
        { type: "DigitalMetals", id: `payout-${payoutId}` },
      ],
    }),
    getDigitalMetalsRedemptionCatalogue: builder.query<
      { items: Record<string, unknown>[] },
      void
    >({
      query: () => ({
        url: "/admin/digital-metals/redemption/catalogue",
        mockKey: "digitalMetalsRedemptionCatalogue",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: ["DigitalMetals"],
    }),
    createDigitalMetalsRedemptionCatalogItem: builder.mutation<
      Record<string, unknown>,
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/admin/digital-metals/redemption/catalogue",
        method: "POST",
        body,
        mockKey: "createDigitalMetalsRedemptionCatalogItem",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    patchDigitalMetalsRedemptionCatalogItem: builder.mutation<
      Record<string, unknown>,
      { itemId: string; body: Record<string, unknown> }
    >({
      query: ({ itemId, body }) => ({
        url: `/admin/digital-metals/redemption/catalogue/${encodeURIComponent(itemId)}`,
        method: "PATCH",
        body,
        mockKey: "patchDigitalMetalsRedemptionCatalogItem",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsRedemptionOrders: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      {
        status?: string;
        customerId?: string;
        limit?: number;
        cursor?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/redemption/orders",
        params: params ?? {},
        mockKey: "digitalMetalsRedemptionOrders",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? { items: [] },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsCustomerBankDestinations: builder.query<
      { items: Record<string, unknown>[] },
      string
    >({
      query: (customerId) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/bank-destinations`,
        mockKey: "digitalMetalsCustomerBankDestinations",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: (_r, _e, customerId) => [
        { type: "DigitalMetals", id: `banks-${customerId}` },
      ],
    }),
    getDigitalMetalsBankVerificationQueue: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      {
        status?: string;
        customerId?: string;
        limit?: number;
        cursor?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/bank-verification/queue",
        params: params ?? {},
        mockKey: "digitalMetalsBankVerificationQueue",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? { items: [] },
      providesTags: ["DigitalMetals"],
    }),
    verifyDigitalMetalsBankDestination: builder.mutation<
      Record<string, unknown>,
      {
        customerId: string;
        destinationId: string;
        note: string;
        activate?: boolean;
        evidenceUploadIds?: string[];
        idempotencyKey: string;
      }
    >({
      query: ({ customerId, destinationId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/bank-destinations/${encodeURIComponent(destinationId)}/verify`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "verifyDigitalMetalsBankDestination",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["DigitalMetals"],
    }),
    disableDigitalMetalsBankDestination: builder.mutation<
      Record<string, unknown>,
      {
        customerId: string;
        destinationId: string;
        note: string;
        evidenceUploadIds?: string[];
        idempotencyKey: string;
      }
    >({
      query: ({ customerId, destinationId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/bank-destinations/${encodeURIComponent(destinationId)}/disable`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "disableDigitalMetalsBankDestination",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsRedemptionOrder: builder.query<
      Record<string, unknown>,
      string
    >({
      query: (orderId) => ({
        url: `/admin/digital-metals/redemption/orders/${encodeURIComponent(orderId)}`,
        mockKey: "digitalMetalsRedemptionOrderDetail",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: (_r, _e, id) => [
        { type: "DigitalMetals", id: `redemption-${id}` },
      ],
    }),
    getDigitalMetalsProcurementEntries: builder.query<
      { items: Record<string, unknown>[]; nextCursor?: string | null },
      {
        entryType?: string;
        status?: string;
        cursor?: string;
        commitmentEntryId?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/procurement/entries",
        params: params ?? {},
        mockKey: "digitalMetalsProcurementEntries",
      }),
      providesTags: ["DigitalMetals"],
    }),
    createDigitalMetalsProcurementEntry: builder.mutation<
      Record<string, unknown>,
      { idempotencyKey: string; body: Record<string, unknown> }
    >({
      query: ({ idempotencyKey, body }) => ({
        url: "/admin/digital-metals/procurement/entries",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "createDigitalMetalsProcurementEntry",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    approveDigitalMetalsProcurementEntry: builder.mutation<
      Record<string, unknown>,
      {
        entryId: string;
        idempotencyKey: string;
        overReceiptApprove?: boolean;
        overReceiptApprovalNote?: string;
      }
    >({
      query: ({ entryId, idempotencyKey, ...body }) => ({
        url: `/admin/digital-metals/procurement/entries/${encodeURIComponent(entryId)}/approve`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "approveDigitalMetalsProcurementEntry",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsProcurementEntry: builder.query<
      Record<string, unknown>,
      string
    >({
      query: (entryId) => ({
        url: `/admin/digital-metals/procurement/entries/${encodeURIComponent(entryId)}`,
        mockKey: "digitalMetalsProcurementEntryDetail",
      }),
      providesTags: (_r, _e, id) => [
        { type: "DigitalMetals", id: `proc-${id}` },
      ],
    }),
    findDigitalMetalsDocumentBySubject: builder.query<
      { artifact: Record<string, unknown> | null },
      Record<string, string>
    >({
      query: (params) => ({
        url: "/admin/digital-metals/documents/by-subject",
        params,
        mockKey: "digitalMetalsDocumentBySubject",
      }),
    }),
    requestDigitalMetalsDocument: builder.mutation<
      Record<string, unknown>,
      { idempotencyKey: string; body: Record<string, unknown> }
    >({
      query: ({ idempotencyKey, body }) => ({
        url: "/admin/digital-metals/documents/request",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "requestDigitalMetalsDocument",
      }),
    }),
    retryDigitalMetalsDocument: builder.mutation<
      Record<string, unknown>,
      { artifactId: string; idempotencyKey: string }
    >({
      query: ({ artifactId, idempotencyKey }) => ({
        url: `/admin/digital-metals/documents/${encodeURIComponent(artifactId)}/retry`,
        method: "POST",
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "retryDigitalMetalsDocument",
      }),
    }),
    getDigitalMetalsDocumentDownloadUrl: builder.mutation<
      { downloadUrl: string },
      string
    >({
      query: (artifactId) => ({
        url: `/admin/digital-metals/documents/${encodeURIComponent(artifactId)}/download-url`,
        mockKey: "digitalMetalsDocumentDownloadUrl",
      }),
    }),
    getDigitalMetalsHedgeLive: builder.query<
      Record<string, unknown>,
      { businessDate?: string } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/hedge/live",
        params: params ?? {},
        mockKey: "digitalMetalsHedgeLive",
      }),
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsHedgeDailyIndex: builder.query<
      Record<string, unknown>,
      { days?: number; endDate?: string } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/hedge/daily-index",
        params: params ?? {},
        mockKey: "digitalMetalsHedgeDailyIndex",
      }),
      providesTags: ["DigitalMetals"],
    }),
    closeDigitalMetalsHedgeDay: builder.mutation<
      Record<string, unknown>,
      { idempotencyKey: string; businessDate?: string; revisionReason?: string }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/digital-metals/hedge/snapshots/close-day",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "closeDigitalMetalsHedgeDay",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsHedgeInvalidated: builder.query<
      { items: Record<string, unknown>[] },
      void
    >({
      query: () => ({
        url: "/admin/digital-metals/hedge/snapshots-invalidated",
        mockKey: "digitalMetalsHedgeInvalidated",
      }),
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsRedemptionFulfilmentQueue: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      {
        status?: string;
        customerId?: string;
        limit?: number;
        cursor?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/redemption/fulfilment/queue",
        params: params ?? {},
        mockKey: "digitalMetalsRedemptionFulfilmentQueue",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? { items: [] },
      providesTags: ["DigitalMetals"],
    }),
    getDigitalMetalsRedemptionChargeRefunds: builder.query<
      {
        items: Record<string, unknown>[];
        meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
      },
      {
        status?: string;
        customerId?: string;
        limit?: number;
        cursor?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/digital-metals/redemption/charge-refunds",
        params: params ?? {},
        mockKey: "digitalMetalsRedemptionChargeRefunds",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          items: Record<string, unknown>[];
          meta?: { nextCursor: string | null; hasMore: boolean; limit: number };
        }) ?? { items: [] },
      providesTags: ["DigitalMetals"],
    }),
    postDigitalMetalsRedemptionFulfilmentAction: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        action: string;
        idempotencyKey: string;
        body: Record<string, unknown>;
      }
    >({
      query: ({ orderId, action, idempotencyKey, body }) => ({
        url: `/admin/digital-metals/redemption/orders/${encodeURIComponent(orderId)}/fulfilment/${action}`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "postDigitalMetalsRedemptionFulfilmentAction",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: (_r, _e, { orderId }) => [
        "DigitalMetals",
        { type: "DigitalMetals", id: `redemption-${orderId}` },
      ],
    }),
    getDigitalMetalsCustomerRiskHolds: builder.query<
      { items: Record<string, unknown>[] },
      string
    >({
      query: (customerId) => ({
        url: `/admin/digital-metals/customers/${encodeURIComponent(customerId)}/risk-holds`,
        mockKey: "digitalMetalsCustomerRiskHolds",
      }),
      providesTags: ["DigitalMetals"],
    }),
    resolveDigitalMetalsRiskHold: builder.mutation<
      Record<string, unknown>,
      { holdId: string; resolutionNote: string; idempotencyKey: string }
    >({
      query: ({ holdId, resolutionNote, idempotencyKey }) => ({
        url: `/admin/digital-metals/risk-holds/${encodeURIComponent(holdId)}/resolve`,
        method: "POST",
        body: { resolutionNote },
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "resolveDigitalMetalsRiskHold",
      }),
      invalidatesTags: ["DigitalMetals"],
    }),
    getEcommerceReports: builder.query<
      ReturnType<typeof adaptAdminReport>,
      ListQueryParams &
        DateRangeQueryParams & {
          reportKey: string;
        }
    >({
      query: ({ reportKey, ...params }) => ({
        url: `/admin/ecommerce/reports/${encodeURIComponent(reportKey)}`,
        params,
        mockKey: "ecommerceReports",
      }),
      transformResponse: adaptAdminReport,
      providesTags: ["Report", "Ecommerce"],
    }),
    getDigitalMetalsReports: builder.query<
      ReturnType<typeof adaptAdminReport>,
      ListQueryParams &
        DateRangeQueryParams & {
          reportKey: string;
          branchId?: string;
        }
    >({
      query: ({ reportKey, ...params }) => ({
        url: `/admin/digital-metals/reports/${encodeURIComponent(reportKey)}`,
        params,
        mockKey: "digitalMetalsReports",
      }),
      transformResponse: adaptAdminReport,
      providesTags: ["Report", "DigitalMetals"],
    }),
    createDigitalMetalsReportExport: builder.mutation<
      NormalizedExportJob,
      { reportKey: string; format: string; params?: Record<string, unknown> }
    >({
      query: ({ reportKey, format, params }) => ({
        url: `/admin/digital-metals/reports/${encodeURIComponent(reportKey)}/export`,
        method: "POST",
        body: {
          format,
          filters: params ?? {},
        },
        mockKey: "digitalMetalsReportExport",
      }),
      transformResponse: (raw) => normalizeExportJob(raw),
      invalidatesTags: [{ type: "Export", id: "LIST" }],
    }),
    createEcommerceReportExport: builder.mutation<
      NormalizedExportJob,
      { reportKey: string; format: string; params?: Record<string, unknown> }
    >({
      query: ({ reportKey, format, params }) => ({
        url: `/admin/ecommerce/reports/${encodeURIComponent(reportKey)}/export`,
        method: "POST",
        body: {
          format,
          filters: params ?? {},
        },
        mockKey: "ecommerceReportExport",
      }),
      transformResponse: (raw) => normalizeExportJob(raw),
      invalidatesTags: [{ type: "Export", id: "LIST" }],
    }),
    getEcommerceOrder: builder.query<
      import("@/src/types/ecommerce-order").EcommerceOrderDetail,
      string
    >({
      query: (orderId) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}`,
        mockKey: "ecommerceOrder",
      }),
      transformResponse: (raw) =>
        (contractPayload(
          raw,
        ) as import("@/src/types/ecommerce-order").EcommerceOrderDetail) ??
        ({} as import("@/src/types/ecommerce-order").EcommerceOrderDetail),
      providesTags: ["Ecommerce"],
    }),
    getEcommerceOrderReturns: builder.query<
      import("@/src/types/ecommerce-order").EcommerceOrderReturnView,
      string
    >({
      query: (orderId) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/returns`,
        mockKey: "ecommerceOrderReturns",
      }),
      transformResponse: (raw) =>
        (contractPayload(
          raw,
        ) as import("@/src/types/ecommerce-order").EcommerceOrderReturnView) ?? {
          orderId: "",
          activeRequest: null,
          items: [],
        },
      providesTags: ["Ecommerce"],
    }),
    decideEcommerceOrderCancellation: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        decision: "APPROVE" | "REJECT";
        expectedVersion: number;
        decisionReason?: string;
        stockDisposition?: "RESTOCK_CONFIRMED" | "STOCK_EXCEPTION";
      }
    >({
      query: ({ orderId, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/cancellation/decision`,
        method: "POST",
        body,
        mockKey: "decideEcommerceOrderCancellation",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    initiateEcommerceOrderCancellation: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        reason: string;
        expectedVersion: number;
        idempotencyKey: string;
        stockDisposition?: "RESTOCK_CONFIRMED" | "STOCK_EXCEPTION";
      }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/cancellation/initiate`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "initiateEcommerceOrderCancellation",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    releaseEcommerceSchemeBacking: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        reason: string;
        expectedVersion: number;
        idempotencyKey: string;
        stockDisposition?: "RESTOCK_CONFIRMED" | "STOCK_EXCEPTION";
      }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/scheme/release-backing`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    recordEcommerceCodCancellationManualRefund: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        idempotencyKey: string;
        amountPaise: number;
        recipient: string;
        method: string;
        reference: string;
        proofNote: string;
      }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/cancellation/cod-manual-refund`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "recordEcommerceCodCancellationManualRefund",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceOrderCancellation: builder.query<
      import("@/src/types/ecommerce-cancellation").EcommerceOrderCancellationView,
      string
    >({
      query: (orderId) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/cancellation`,
        mockKey: "ecommerceOrderCancellation",
      }),
      transformResponse: (raw) =>
        (contractPayload(
          raw,
        ) as import("@/src/types/ecommerce-cancellation").EcommerceOrderCancellationView) ??
        {},
      providesTags: ["Ecommerce"],
    }),
    downloadEcommerceOrderInvoice: builder.query<
      { blobUrl: string; filename: string },
      { orderId: string; orderNumber?: string }
    >({
      async queryFn({ orderId, orderNumber }) {
        const safeName = (orderNumber ?? `order-${orderId}`).replace(
          /[^\w.-]+/g,
          "_",
        );
        const filename = safeName.endsWith(".pdf")
          ? safeName
          : `${safeName}.pdf`;
        if (env.useMocks) {
          const blob = new Blob(["%PDF-1.4 mock ecommerce invoice"], {
            type: "application/pdf",
          });
          return {
            data: { blobUrl: URL.createObjectURL(blob), filename },
          };
        }
        try {
          const blob = await fetchAuthorizedBlob(
            `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/invoice.pdf`,
          );
          return {
            data: { blobUrl: URL.createObjectURL(blob), filename },
          };
        } catch (error) {
          return { error: error as FetchBaseQueryError };
        }
      },
    }),
    getEcommerceOrderPaymentAttempts: builder.query<
      { items: Record<string, unknown>[] },
      string
    >({
      query: (orderId) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/payment-attempts`,
        mockKey: "ecommerceOrderPaymentAttempts",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceOrderPaymentAttemptEvents: builder.query<
      { items: Record<string, unknown>[] },
      { orderId: string; paymentAttemptId?: string }
    >({
      query: ({ orderId, paymentAttemptId }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/payment-attempt-events`,
        params: paymentAttemptId ? { paymentAttemptId } : undefined,
        mockKey: "ecommerceOrderPaymentAttemptEvents",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: ["Ecommerce"],
    }),
    getEcommercePaymentExceptions: builder.query<
      { items: Record<string, unknown>[] },
      { limit?: number } | void
    >({
      query: (params) => ({
        url: "/admin/ecommerce/payment-exceptions",
        params: params ?? {},
        mockKey: "ecommercePaymentExceptions",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: ["Ecommerce"],
    }),
    getPaymentsNeedingAttention: builder.query<
      {
        computedAt?: string;
        items: Record<string, unknown>[];
        domainsIncluded?: { ecommerce?: boolean; digitalMetals?: boolean };
      },
      { limit?: number } | void
    >({
      query: (params) => ({
        url: "/admin/payments/needing-attention",
        params: params ?? {},
        mockKey: "paymentsNeedingAttention",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as {
          computedAt?: string;
          items: Record<string, unknown>[];
          domainsIncluded?: { ecommerce?: boolean; digitalMetals?: boolean };
        }) ?? { items: [] },
      providesTags: ["Ecommerce", "DigitalMetals"],
    }),
    getEcommerceOrderEvents: builder.query<
      { items: Record<string, unknown>[] },
      string
    >({
      query: (orderId) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/events`,
        mockKey: "ecommerceOrderEvents",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceOrderPaymentExceptionRefund: builder.query<
      Record<string, unknown>,
      string
    >({
      query: (orderId) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/payment-exception-refund`,
        mockKey: "ecommerceOrderPaymentExceptionRefund",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      providesTags: ["Ecommerce"],
    }),
    initiateEcommerceOrderPaymentExceptionRefund: builder.mutation<
      Record<string, unknown>,
      { orderId: string; refundId?: string }
    >({
      query: ({ orderId, refundId }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/payment-exception-refund/initiate`,
        method: "POST",
        body: refundId ? { refundId } : {},
        mockKey: "initiateEcommerceOrderPaymentExceptionRefund",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    recordEcommerceOrderPaymentExceptionRefundManual: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        refundId?: string;
        providerRefundReference: string;
        reason: string;
        evidenceNote: string;
      }
    >({
      query: ({ orderId, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/payment-exception-refund/record-manual`,
        method: "POST",
        body,
        mockKey: "recordEcommerceOrderPaymentExceptionRefundManual",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    transitionEcommerceOrderFulfilment: builder.mutation<
      Record<string, unknown>,
      { orderId: string; targetStatus: string; expectedVersion: number }
    >({
      query: ({ orderId, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/fulfilment-transition`,
        method: "POST",
        body,
        mockKey: "transitionEcommerceOrderFulfilment",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    shipEcommerceOrder: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        expectedVersion: number;
        carrierName?: string;
        trackingNumber?: string;
        trackingUrl?: string;
        idempotencyKey: string;
      }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/ship`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "shipEcommerceOrder",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    confirmEcommerceOrderDelivery: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        expectedVersion: number;
        proofReference: string;
        recipientName: string;
        courierCollectionReference?: string;
        courierCollectionEvidenceNote?: string;
        idempotencyKey: string;
      }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/confirm-delivery`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "confirmEcommerceOrderDelivery",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    readyEcommerceOrderForPickup: builder.mutation<
      Record<string, unknown>,
      { orderId: string; expectedVersion: number; idempotencyKey: string }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/ready-for-pickup`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "readyEcommerceOrderForPickup",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    reissueEcommercePickupCode: builder.mutation<Record<string, unknown>, { orderId: string; expectedVersion: number; idempotencyKey: string }>({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/pickup-code`, method: "POST", body, mockKey: "reissueEcommercePickupCode",
        headers: { "X-Idempotency-Key": idempotencyKey },
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    confirmEcommercePickupCollection: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        expectedVersion: number;
        pickupCode: string;
        recipientName: string;
        staffHandoverConfirmed: true;
        idempotencyKey: string;
      }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/confirm-pickup-collection`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "confirmEcommercePickupCollection",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    patchEcommerceOrderDeliveryTracking: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        expectedVersion: number;
        carrierName?: string;
        trackingNumber?: string;
        trackingUrl?: string;
        dispatchedAt?: string;
        deliveredAt?: string;
      }
    >({
      query: ({ orderId, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/delivery-tracking`,
        method: "PATCH",
        body,
        mockKey: "patchEcommerceOrderDeliveryTracking",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceReturnRequests: builder.query<
      { items: Record<string, unknown>[] },
      void
    >({
      query: () => ({
        url: "/admin/ecommerce/return-requests",
        mockKey: "ecommerceReturnRequests",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as { items: Record<string, unknown>[] }) ?? {
          items: [],
        },
      providesTags: ["Ecommerce"],
    }),
    decideEcommerceReturnRequest: builder.mutation<
      Record<string, unknown>,
      {
        returnRequestId: string;
        decision: "APPROVE" | "REJECT";
        expectedVersion: number;
        decisionReason?: string;
      }
    >({
      query: ({ returnRequestId, ...body }) => ({
        url: `/admin/ecommerce/return-requests/${encodeURIComponent(returnRequestId)}/decision`,
        method: "POST",
        body,
        mockKey: "decideEcommerceReturnRequest",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    recordEcommerceReturnReceived: builder.mutation<
      Record<string, unknown>,
      {
        returnRequestId: string;
        expectedVersion: number;
        receiptNote?: string;
      }
    >({
      query: ({ returnRequestId, ...body }) => ({
        url: `/admin/ecommerce/return-requests/${encodeURIComponent(returnRequestId)}/received`,
        method: "POST",
        body,
        mockKey: "recordEcommerceReturnReceived",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    recordEcommerceReturnInspection: builder.mutation<
      Record<string, unknown>,
      {
        returnRequestId: string;
        expectedVersion: number;
        inspectionNote: string;
        inspectionOutcome: "APPROVED_FOR_RESALE" | "REJECTED_NOT_RESALABLE";
        confirmRestockInventory?: boolean;
      }
    >({
      query: ({ returnRequestId, ...body }) => ({
        url: `/admin/ecommerce/return-requests/${encodeURIComponent(returnRequestId)}/inspection`,
        method: "POST",
        body,
        mockKey: "recordEcommerceReturnInspection",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    createEcommerceReturnRefundCase: builder.mutation<
      Record<string, unknown>,
      { returnRequestId: string; expectedVersion: number }
    >({
      query: ({ returnRequestId, ...body }) => ({
        url: `/admin/ecommerce/return-requests/${encodeURIComponent(returnRequestId)}/refund-case`,
        method: "POST",
        body,
        mockKey: "createEcommerceReturnRefundCase",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    recordEcommerceReturnManualRefund: builder.mutation<
      Record<string, unknown>,
      {
        returnRequestId: string;
        expectedVersion: number;
        amountPaise: number;
        recipient: string;
        method: string;
        reference: string;
        proofNote: string;
      }
    >({
      query: ({ returnRequestId, ...body }) => ({
        url: `/admin/ecommerce/return-requests/${encodeURIComponent(returnRequestId)}/record-manual-refund`,
        method: "POST",
        body,
        mockKey: "recordEcommerceReturnManualRefund",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    resolveEcommerceReturnRequest: builder.mutation<
      Record<string, unknown>,
      {
        returnRequestId: string;
        expectedVersion: number;
        resolutionNote: string;
        replacementOrderId?: string;
        manualSettlementNote?: string;
      }
    >({
      query: ({ returnRequestId, ...body }) => ({
        url: `/admin/ecommerce/return-requests/${encodeURIComponent(returnRequestId)}/resolve`,
        method: "POST",
        body,
        mockKey: "resolveEcommerceReturnRequest",
      }),
      transformResponse: (raw) =>
        (contractPayload(raw) as Record<string, unknown>) ?? {},
      invalidatesTags: ["Ecommerce"],
    }),
    acceptEcommerceCodOrder: builder.mutation<
      Record<string, unknown>,
      { orderId: string; expectedVersion: number }
    >({
      query: ({ orderId, expectedVersion }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/cod/accept`,
        method: "POST",
        body: { expectedVersion },
        mockKey: "acceptEcommerceCodOrder",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    rejectEcommerceCodOrder: builder.mutation<
      Record<string, unknown>,
      { orderId: string; expectedVersion: number; reason?: string }
    >({
      query: ({ orderId, expectedVersion, reason }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/cod/reject`,
        method: "POST",
        body: { expectedVersion, reason },
        mockKey: "rejectEcommerceCodOrder",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    confirmEcommerceCourierCodCollection: builder.mutation<
      Record<string, unknown>,
      {
        orderId: string;
        expectedVersion: number;
        reference: string;
        evidenceNote?: string;
        providerId?: string;
        trackingReference?: string;
        idempotencyKey: string;
      }
    >({
      query: ({ orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/courier-cod/confirm-collection`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "confirmEcommerceCourierCodCollection",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    listCourierCodOrders: builder.query<
      {
        items: Array<{
          orderId: string;
          orderNumber: string;
          status: string;
          totalPaise: number;
          expectedCodPaise: number;
          version: number;
          updatedAt?: string;
          courierCod?: Record<string, unknown> | null;
        }>;
        meta: { nextCursor: string | null; hasMore: boolean };
      },
      { queue: string; cursor?: string; limit?: number }
    >({
      query: (params) => ({
        url: "/admin/ecommerce/courier-cod/orders",
        params,
        mockKey: "listCourierCodOrders",
      }),
      transformResponse: (raw) => {
        const meta = contractMeta(raw) as {
          nextCursor?: string | null;
          hasMore?: boolean;
        };
        const payload = contractPayload(raw);
        const items = Array.isArray(payload) ? payload : [];
        return {
          items,
          meta: {
            nextCursor: meta?.nextCursor ?? null,
            hasMore: Boolean(meta?.hasMore),
          },
        };
      },
      providesTags: ["Ecommerce"],
    }),
    getEcommerceCourierCodSummary: builder.query<
      import("@/src/types/ecommerce-order").EcommerceCourierCodWorkspaceSummary,
      void
    >({
      query: () => ({
        url: "/admin/ecommerce/courier-cod/summary",
        mockKey: "getEcommerceCourierCodSummary",
      }),
      transformResponse: (raw) =>
        contractPayload(
          raw,
        ) as import("@/src/types/ecommerce-order").EcommerceCourierCodWorkspaceSummary,
      providesTags: ["Ecommerce"],
    }),
    listEcommerceCodRemittanceBatches: builder.query<
      {
        items: import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch[];
        meta: { nextCursor: string | null; hasMore: boolean };
      },
      { cursor?: string; limit?: number }
    >({
      query: (params) => ({
        url: "/admin/ecommerce/courier-cod/remittance-batches",
        params,
        mockKey: "listEcommerceCodRemittanceBatches",
      }),
      transformResponse: (raw) => {
        const meta = contractMeta(raw) as {
          nextCursor?: string | null;
          hasMore?: boolean;
        };
        const payload = contractPayload(raw);
        const items = (
          Array.isArray(payload) ? payload : []
        ) as import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch[];
        return {
          items,
          meta: {
            nextCursor: meta?.nextCursor ?? null,
            hasMore: Boolean(meta?.hasMore),
          },
        };
      },
      providesTags: ["Ecommerce"],
    }),
    createEcommerceCodRemittanceBatch: builder.mutation<
      import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch,
      {
        statementReference: string;
        providerId?: string;
        idempotencyKey: string;
      }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/ecommerce/courier-cod/remittance-batches",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "createEcommerceCodRemittanceBatch",
      }),
      transformResponse: (raw) =>
        contractPayload(
          raw,
        ) as import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch,
      invalidatesTags: ["Ecommerce"],
    }),
    getEcommerceCodRemittanceBatch: builder.query<
      {
        batch: import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch;
        lines: Array<{
          _id: string;
          orderId: string;
          orderNumber?: string | null;
          grossPaise: number;
          feePaise?: number;
          netPaise?: number;
          status: string;
        }>;
      },
      string
    >({
      query: (batchId) => ({
        url: `/admin/ecommerce/courier-cod/remittance-batches/${encodeURIComponent(batchId)}`,
        mockKey: "getEcommerceCodRemittanceBatch",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          batch: import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch;
          lines: Array<{
            _id: string;
            orderId: string;
            orderNumber?: string | null;
            grossPaise: number;
            feePaise?: number;
            netPaise?: number;
            status: string;
          }>;
        },
      providesTags: ["Ecommerce"],
    }),
    addEcommerceCodRemittanceBatchLine: builder.mutation<
      Record<string, unknown>,
      {
        batchId: string;
        orderId: string;
        grossPaise: number;
        feePaise?: number;
        idempotencyKey: string;
      }
    >({
      query: ({ batchId, orderId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/courier-cod/remittance-batches/${encodeURIComponent(batchId)}/orders/${encodeURIComponent(orderId)}/lines`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "addEcommerceCodRemittanceBatchLine",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    reconcileEcommerceCodRemittanceBatch: builder.mutation<
      import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch,
      {
        batchId: string;
        bankCreditReference: string;
        bankCreditPaise: number;
        bankCreditedAt?: string;
        idempotencyKey: string;
      }
    >({
      query: ({ batchId, idempotencyKey, ...body }) => ({
        url: `/admin/ecommerce/courier-cod/remittance-batches/${encodeURIComponent(batchId)}/reconcile`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "reconcileEcommerceCodRemittanceBatch",
      }),
      transformResponse: (raw) =>
        contractPayload(
          raw,
        ) as import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch,
      invalidatesTags: ["Ecommerce"],
    }),
    recordEcommerceCourierMoneyReceived: builder.mutation<
      {
        batch: import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch;
        lines: Array<Record<string, unknown>>;
        reconciliation: {
          status: string;
          discrepancyPaise: number;
          bankCreditPaise: number;
          netExpectedPaise: number | null;
          outcomeLabel: string;
        };
      },
      {
        orderIds: string[];
        bankCreditReference: string;
        bankCreditRupees: string | number;
        totalCourierFeeRupees?: string | number;
        bankCreditedAt?: string;
        statementReference?: string;
        idempotencyKey: string;
      }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/ecommerce/courier-cod/record-money-received",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "recordEcommerceCourierMoneyReceived",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          batch: import("@/src/types/ecommerce-order").EcommerceCodRemittanceBatch;
          lines: Array<Record<string, unknown>>;
          reconciliation: {
            status: string;
            discrepancyPaise: number;
            bankCreditPaise: number;
            netExpectedPaise: number | null;
            outcomeLabel: string;
          };
        },
      invalidatesTags: ["Ecommerce"],
    }),
    retryEcommerceOrderPaymentAttemptReconcile: builder.mutation<
      Record<string, unknown>,
      { orderId: string; paymentAttemptId: string; reason: string }
    >({
      query: ({ orderId, paymentAttemptId, reason }) => ({
        url: `/admin/ecommerce/orders/${encodeURIComponent(orderId)}/payment-attempts/${encodeURIComponent(paymentAttemptId)}/reconcile-retry`,
        method: "POST",
        body: { reason },
        mockKey: "retryEcommerceOrderPaymentAttemptReconcile",
      }),
      invalidatesTags: ["Ecommerce"],
    }),
    previewPlanSchedule: builder.mutation<
      import("@/src/features/schemes/plan-preview-types").PlanSchedulePreviewData,
      Record<string, unknown>
    >({
      query: (body) => ({
        url: "/admin/scheme-plans/preview-schedule",
        method: "POST",
        body,
        mockKey: "planPreviewSchedule",
      }),
      transformResponse: (raw) => contractPayload(raw) as any,
    }),
    createPaymentLink: builder.mutation<
      { id: string; url: string; status: string; expiresAt: string },
      {
        schemeId: string;
        amountPaise?: number;
        amount?: number;
        targetCycle?: string | null;
        expectedPositionVersion?: number | null;
        idempotencyKey: string;
      }
    >({
      query: ({
        schemeId,
        amountPaise,
        amount,
        targetCycle,
        expectedPositionVersion,
        idempotencyKey,
      }) => ({
        url: "/admin/payment-links",
        method: "POST",
        body: {
          schemeId,
          amountPaise: Math.round(
            amountPaise ?? (amount != null ? Number(amount) * 100 : NaN),
          ),
          ...(targetCycle != null ? { targetCycle } : {}),
          ...(expectedPositionVersion != null
            ? { expectedPositionVersion }
            : {}),
        },
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "createPaymentLink",
      }),
      transformResponse: (raw) => contractPayload(raw) as any,
      invalidatesTags: ["Payment", "Enrollment", "Report"],
    }),
    getOverdues: builder.query<
      ReturnType<typeof adaptDueList>,
      ListQueryParams & DateRangeQueryParams & { q?: string }
    >({
      query: (params) => ({
        url: "/admin/overdues",
        params,
        mockKey: "overdues",
      }),
      transformResponse: adaptDueList,
      providesTags: ["Enrollment"],
    }),
    createReportExport: builder.mutation<
      {
        exportId: string;
        status: string;
        downloadUrl?: string;
        statusUrl?: string;
      },
      { reportKey: string; format: string; params?: Record<string, unknown> }
    >({
      query: ({ reportKey, format, params }) => ({
        url: "/admin/exports",
        method: "POST",
        body: {
          type: mapReportKeyToExportType(reportKey),
          format,
          filters: params ?? {},
        },
        mockKey: "createExport",
      }),
      transformResponse: (raw) => normalizeExportJob(raw),
      invalidatesTags: [{ type: "Export", id: "LIST" }],
    }),
    getExportStatus: builder.query<NormalizedExportJob, string>({
      query: (exportId) => ({
        url: `/admin/exports/${exportId}`,
        params: { exportId },
        mockKey: "exportStatus",
      }),
      transformResponse: (raw) => normalizeExportJob(raw),
    }),
    getCustomerAnalytics: builder.query<
      ReturnType<typeof adaptCustomerAnalytics>,
      {
        branchId?: string;
        period?: string;
        from?: string;
        to?: string;
        groupBy?: string;
      } | void
    >({
      query: (params) => ({
        url: "/admin/customers/analytics",
        params: params ?? { period: "THIS_MONTH" },
        mockKey: "customerAnalytics",
      }),
      transformResponse: adaptCustomerAnalytics,
    }),
    getRedemptions: builder.query<
      ReturnType<typeof adaptRedemptions>,
      | (ListQueryParams &
          DateRangeQueryParams & {
            status?: string;
            q?: string;
            open?: string;
            branchId?: string;
          })
      | void
    >({
      query: (params) => ({
        url: "/admin/redemptions",
        params: params ?? {},
        mockKey: "redemptions",
      }),
      transformResponse: adaptRedemptions,
      providesTags: ["Enrollment"],
    }),
    approveRedemption: builder.mutation<
      unknown,
      { id: string; expectedVersion?: number }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/redemptions/${id}/approve`,
        method: "POST",
        params: { id },
        body,
        mockKey: "approveRedemption",
      }),
      invalidatesTags: ["Enrollment", "Dashboard", "Report"],
    }),
    completeRedemption: builder.mutation<
      unknown,
      { id: string; remarks?: string; handoverOtp: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/redemptions/${id}/complete`,
        method: "POST",
        params: { id },
        body,
        mockKey: "completeRedemption",
      }),
      invalidatesTags: ["Enrollment", "Dashboard", "Report"],
    }),
    releaseRedemptionHandoverOtp: builder.mutation<
      {
        redemptionId?: string;
        expiresAt?: string;
        handoverOtpActive?: boolean;
        shareHint?: string;
      },
      { id: string; idempotencyKey: string }
    >({
      query: ({ id, idempotencyKey }) => ({
        url: `/admin/redemptions/${id}/release-handover-otp`,
        method: "POST",
        params: { id },
        body: {},
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "releaseRedemptionHandoverOtp",
      }),
      invalidatesTags: ["Enrollment"],
    }),
    getRedemption: builder.query<RedemptionDetailView, string>({
      query: (id) => ({
        url: `/admin/redemptions/${id}`,
        params: { id },
        mockKey: "getRedemption",
      }),
      transformResponse: adaptRedemptionDetail,
      providesTags: ["Enrollment"],
    }),
    rejectRedemption: builder.mutation<
      unknown,
      { id: string; reason?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/admin/redemptions/${id}/reject`,
        method: "POST",
        params: { id },
        body,
        mockKey: "rejectRedemption",
      }),
      invalidatesTags: ["Enrollment", "Dashboard", "Report"],
    }),
    getRedemptionReceipt: builder.query<Record<string, unknown>, string>({
      query: (id) => ({
        url: `/admin/redemptions/${id}/receipt`,
        params: { id },
        mockKey: "getRedemptionReceipt",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
    }),
    getStaffCashDetail: builder.query<
      {
        receiptCount: number;
        collections: {
          receiptNo: string;
          customer: string;
          amount: number;
          paidAt?: string;
        }[];
        cashInHand?: { amountPaise: number };
        availableForHandover?: { amountPaise: number };
        cashPendingAcceptance?: { amountPaise: number };
      },
      string
    >({
      query: (staffId) => ({
        url: `/admin/cash/staff-balances/${staffId}`,
        params: { staffId },
        mockKey: "staffCashDetail",
      }),
      transformResponse: (raw) => {
        const data = contractPayload<any>(raw) ?? {};
        const collections = (data.collections ?? []).map((row: any) => ({
          receiptNo: String(row.receiptNumber ?? row.receiptNo ?? "—"),
          customer: String(
            row.customer?.name ?? row.customerName ?? row.customerId ?? "—",
          ),
          amount: fromPaise(row.amountPaise ?? row.amount),
          paidAt: row.paidAt,
        }));
        return {
          ...data,
          receiptCount: data.receiptCount ?? collections.length,
          collections,
        };
      },
    }),
    getEntityAudit: builder.query<
      ReturnType<typeof adaptAuditEvents>,
      {
        entityType: string;
        entityId: string;
        cursor?: string;
        limit?: number;
      }
    >({
      query: ({ entityType, entityId, ...params }) => ({
        url: `/admin/${
          entityType === "scheme"
            ? "schemes"
            : entityType === "customer"
              ? "customers"
              : entityType === "payment"
                ? "payments"
                : entityType === "grievance"
                  ? "grievances"
                  : entityType === "redemption"
                    ? "redemptions"
                    : "cash/handovers"
        }/${entityId}/audit-events`,
        params: { entityId, ...params },
        mockKey: "entityAudit",
      }),
      transformResponse: adaptAuditEvents,
    }),
    getAudit: builder.query<
      ReturnType<typeof adaptAuditEvents>,
      | (ListQueryParams &
          DateRangeQueryParams & {
            q?: string;
            type?: string;
            entityType?: string;
            action?: string;
            branchId?: string;
          })
      | void
    >({
      query: (params) => ({
        url: "/admin/audit-events",
        params: params ?? {},
        mockKey: "audit",
      }),
      transformResponse: adaptAuditEvents,
    }),
    getSettings: builder.query<any, void>({
      query: () => ({
        url: "/admin/settings/profile",
        mockKey: "settingsProfile",
      }),
      transformResponse: (raw) => contractPayload(raw) as any,
      providesTags: ["Settings"],
    }),
    getGatewaySettlementRuns: builder.query<
      Record<string, any>[],
      { limit?: number; cursor?: string } | void
    >({
      query: (params) => ({
        url: "/admin/gateway/settlement-runs",
        params: params ?? {},
        mockKey: "getGatewaySettlementRuns",
      }),
      transformResponse: (raw) => {
        const value = contractPayload<any>(raw) ?? [];
        return Array.isArray(value) ? value : (value.data ?? value.items ?? []);
      },
      providesTags: ["Payment"],
    }),
    /** PhonePe accounts the jeweller can upload statements for: the main one plus any branch accounts. */
    getGatewayAccounts: builder.query<
      Array<{ gatewayAccountKey: string; label: string; branchId: string | null; branchName: string | null; current: boolean }>,
      void
    >({
      query: () => ({ url: "/admin/gateway/accounts", mockKey: "getGatewayAccounts" }),
      transformResponse: (raw) => {
        const value = contractPayload<any>(raw) ?? [];
        return Array.isArray(value) ? value : (value.data ?? value.items ?? []);
      },
      providesTags: ["Payment"],
    }),
    getGatewaySettlementMismatches: builder.query<
      Record<string, any>[],
      { status?: string; limit?: number; cursor?: string } | void
    >({
      query: (params) => ({
        url: "/admin/gateway/settlement-mismatches",
        params: params ?? {},
        mockKey: "getGatewaySettlementMismatches",
      }),
      transformResponse: (raw) => {
        const value = contractPayload<any>(raw) ?? [];
        return Array.isArray(value) ? value : (value.data ?? value.items ?? []);
      },
      providesTags: ["Payment"],
    }),
    uploadGatewaySettlement: builder.mutation<
      Record<string, any>,
      {
        businessDate: string;
        contentType: "CSV" | "JSON";
        sourceFileName?: string;
        /** Omit for the main PhonePe account. */
        gatewayAccountKey?: string;
        items: Array<{
          providerTransactionId?: string;
          providerRefundId?: string;
          expectedAmountPaise?: number;
          settledAmountPaise: number;
          matchedPaymentId?: string;
          matchedRefundId?: string;
        }>;
        idempotencyKey: string;
      }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/gateway/settlement-runs/upload",
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "uploadGatewaySettlement",
      }),
      transformResponse: (raw) => contractPayload(raw) as Record<string, any>,
      invalidatesTags: ["Payment", "Dashboard", "Report"],
    }),
    resolveGatewaySettlementMismatch: builder.mutation<
      Record<string, any>,
      {
        mismatchId: string;
        category: string;
        reason: string;
        expectedVersion?: number;
        idempotencyKey: string;
      }
    >({
      query: ({ mismatchId, idempotencyKey, ...body }) => ({
        url: `/admin/gateway/settlement-mismatches/${mismatchId}/resolve`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "resolveGatewaySettlementMismatch",
      }),
      transformResponse: (raw) => contractPayload(raw) as Record<string, any>,
      invalidatesTags: ["Payment"],
    }),
    reopenGatewaySettlementMismatch: builder.mutation<
      Record<string, any>,
      { mismatchId: string; reason: string; idempotencyKey: string }
    >({
      query: ({ mismatchId, idempotencyKey, ...body }) => ({
        url: `/admin/gateway/settlement-mismatches/${mismatchId}/reopen`,
        method: "POST",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "reopenGatewaySettlementMismatch",
      }),
      transformResponse: (raw) => contractPayload(raw) as Record<string, any>,
      invalidatesTags: ["Payment"],
    }),
    getDashboardActivity: builder.query<
      ReturnType<typeof adaptListBundle>,
      ListQueryParams | void
    >({
      query: (params) => ({
        url: "/admin/dashboard/activity",
        params: params ?? {},
        mockKey: "getDashboardActivity",
      }),
      transformResponse: adaptListBundle,
      providesTags: ["Dashboard"],
    }),
    getCollectionsSummary: builder.query<
      Record<string, unknown>,
      { from?: string; to?: string; branchId?: string } | void
    >({
      query: (params) => ({
        url: "/admin/collections/summary",
        params: params ?? {},
        mockKey: "getCollectionsSummary",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      providesTags: ["Dashboard"],
    }),
    getSubscriptionUsage: builder.query<Record<string, unknown>, void>({
      query: () => ({
        url: "/admin/subscription/usage",
        mockKey: "subscriptionUsage",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      providesTags: ["Settings"],
    }),
    getDefaulters: builder.query<
      ReturnType<typeof adaptDueList>,
      (ListQueryParams & { q?: string; branchId?: string }) | void
    >({
      query: (params) => ({
        url: "/admin/defaulters",
        params: params ?? {},
        mockKey: "getDefaulters",
      }),
      transformResponse: adaptDueList,
      providesTags: ["Enrollment"],
    }),
    getFlexibleLocks: builder.query<
      ReturnType<typeof adaptListBundle>,
      (ListQueryParams & { branchId?: string }) | void
    >({
      query: (params) => ({
        url: "/admin/flexible-locks",
        params: params ?? {},
        mockKey: "getFlexibleLocks",
      }),
      transformResponse: adaptListBundle,
      providesTags: ["Enrollment"],
    }),
    getDuesCount: builder.query<Record<string, unknown>, void>({
      query: () => ({
        url: "/admin/dues/count",
        mockKey: "getDuesCount",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as Record<string, unknown>,
      providesTags: ["Enrollment"],
    }),
    getNavBadges: builder.query<
      {
        dues: number;
        cashHandovers: number;
        openRedemptions: number;
        failedMessages: number;
        paymentsNeedingAttention: number;
      },
      { branchId?: string } | void
    >({
      query: (params) => ({
        url: "/admin/nav-badges",
        params: params ?? {},
        mockKey: "getNavBadges",
      }),
      transformResponse: (raw) => {
        const data = contractPayload(raw) as Record<string, unknown>;
        return {
          dues: Number(data.dues ?? data.count ?? 0),
          cashHandovers: Number(data.cashHandovers ?? 0),
          openRedemptions: Number(data.openRedemptions ?? 0),
          failedMessages: Number(data.failedMessages ?? 0),
          paymentsNeedingAttention: Number(data.paymentsNeedingAttention ?? 0),
        };
      },
      providesTags: ["Dashboard", "Enrollment", "Cash", "Message"],
    }),
    getMaturitiesCalendar: builder.query<
      { month?: string; days: { date: string; count: number }[]; items: any[] },
      { month?: string; branchId?: string; planId?: string; collectionFrequency?: string; bonusStatus?: string } | void
    >({
      query: (params) => ({
        url: "/admin/maturities/calendar",
        params: params ?? {},
        mockKey: "getMaturitiesCalendar",
      }),
      transformResponse: (raw) => {
        const payload = contractPayload<any>(raw) ?? {};
        const bundle = adaptListBundle({
          items: payload.items ?? [],
          summary: {},
          page: { total: payload.items?.length ?? 0 },
        });
        return {
          month: payload.month,
          days: Array.isArray(payload.days) ? payload.days : [],
          items: bundle.items,
        };
      },
      providesTags: ["Enrollment"],
    }),
    listExports: builder.query<
      ReturnType<typeof adaptListBundle>,
      ListQueryParams | void
    >({
      query: (params) => ({
        url: "/admin/exports",
        params: params ?? {},
        mockKey: "listExports",
      }),
      transformResponse: adaptListBundle,
      providesTags: [{ type: "Export", id: "LIST" }],
    }),
    presignEcommerceUpload: builder.mutation<
      {
        uploadId: string;
        uploadUrl: string;
        method: string;
        headers: Record<string, string>;
        expiresAt: string;
      },
      {
        purpose: string;
        fileName: string;
        contentType: string;
        sizeBytes: number;
      }
    >({
      query: (body) => ({
        url: "/admin/ecommerce/uploads/presign",
        method: "POST",
        body,
        mockKey: "presignEcommerceUpload",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          uploadId: string;
          uploadUrl: string;
          method: string;
          headers: Record<string, string>;
          expiresAt: string;
        },
    }),
    completeEcommerceUpload: builder.mutation<
      { uploadId: string; status: string; viewUrl?: string },
      string
    >({
      query: (uploadId) => ({
        url: `/admin/ecommerce/uploads/${uploadId}/complete`,
        method: "POST",
        params: { uploadId },
        mockKey: "completeEcommerceUpload",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          uploadId: string;
          status: string;
          viewUrl?: string;
        },
    }),
    presignUpload: builder.mutation<
      {
        uploadId: string;
        uploadUrl: string;
        method: string;
        headers: Record<string, string>;
        expiresAt: string;
      },
      {
        purpose: string;
        fileName: string;
        contentType: string;
        sizeBytes: number;
      }
    >({
      query: (body) => ({
        url: "/admin/uploads/presign",
        method: "POST",
        body,
        mockKey: "presignUpload",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          uploadId: string;
          uploadUrl: string;
          method: string;
          headers: Record<string, string>;
          expiresAt: string;
        },
    }),
    completeUpload: builder.mutation<
      { uploadId: string; status: string; viewUrl?: string },
      string
    >({
      query: (uploadId) => ({
        url: `/admin/uploads/${uploadId}/complete`,
        method: "POST",
        params: { uploadId },
        mockKey: "completeUpload",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          uploadId: string;
          status: string;
          viewUrl?: string;
        },
    }),
    getEcommerceUploadDownload: builder.query<
      {
        uploadId: string;
        status: string;
        fileName?: string | null;
        contentType?: string | null;
        downloadUrl: string;
      },
      string
    >({
      query: (uploadId) => ({
        url: `/admin/ecommerce/uploads/${uploadId}`,
        params: { uploadId },
        mockKey: "getEcommerceUploadDownload",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          uploadId: string;
          status: string;
          fileName?: string | null;
          contentType?: string | null;
          downloadUrl: string;
        },
    }),
    getUploadDownload: builder.query<
      {
        uploadId: string;
        status: string;
        fileName?: string | null;
        contentType?: string | null;
        downloadUrl: string;
      },
      string
    >({
      query: (uploadId) => ({
        url: `/admin/uploads/${uploadId}`,
        params: { uploadId },
        mockKey: "getUploadDownload",
      }),
      transformResponse: (raw) =>
        contractPayload(raw) as {
          uploadId: string;
          status: string;
          fileName?: string | null;
          contentType?: string | null;
          downloadUrl: string;
        },
    }),
    /* ── Gold Lease (custom module) ── */
    getGoldLeaseSummary: builder.query<GoldLeaseAdminSummary, { branchId?: string } | void>({
      query: (params) => ({ url: "/admin/gold-lease/summary", params: params ?? {}, mockKey: "goldLeaseSummary" }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseAdminSummary,
      providesTags: [{ type: "GoldLease", id: "summary" }],
    }),
    getGoldLeaseSettings: builder.query<GoldLeaseSettings, void>({
      query: () => ({ url: "/admin/gold-lease/settings", mockKey: "goldLeaseSettings" }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseSettings,
      providesTags: [{ type: "GoldLease", id: "settings" }],
    }),
    patchGoldLeaseSettings: builder.mutation<
      GoldLeaseSettings,
      {
        idempotencyKey: string;
        expectedVersion: number;
        termMonths?: number;
        minQuantityUg?: string;
        monthlyBps?: number;
        payAccruedOnEarlyClose?: boolean;
        customerSelfServe?: boolean;
        termsText?: string;
      }
    >({
      query: ({ idempotencyKey, ...body }) => ({
        url: "/admin/gold-lease/settings",
        method: "PATCH",
        body,
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "goldLeaseSettingsPatch",
      }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseSettings,
      invalidatesTags: [{ type: "GoldLease", id: "settings" }],
    }),
    getGoldLeaseCustomerOverview: builder.query<GoldLeaseCustomerOverview, string>({
      query: (customerId) => ({
        url: `/admin/gold-lease/customers/${encodeURIComponent(customerId)}`,
        mockKey: "goldLeaseCustomerOverview",
      }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseCustomerOverview,
      providesTags: (_r, _e, customerId) => [{ type: "GoldLease", id: `customer-${customerId}` }],
    }),
    quoteGoldLease: builder.mutation<GoldLeaseQuote, { customerId: string; quantityUg: string }>({
      query: ({ customerId, quantityUg }) => ({
        url: `/admin/gold-lease/customers/${encodeURIComponent(customerId)}/quote`,
        method: "POST",
        body: { quantityUg },
        mockKey: "goldLeaseQuote",
      }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseQuote,
    }),
    createGoldLease: builder.mutation<
      GoldLeaseDetail,
      { customerId: string; idempotencyKey: string; quantityUg: string; quoteRateVersionId: string; remarks?: string }
    >({
      query: ({ customerId, idempotencyKey, ...body }) => ({
        url: `/admin/gold-lease/customers/${encodeURIComponent(customerId)}/leases`,
        method: "POST",
        body: { ...body, customerConsent: true },
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "goldLeaseCreate",
      }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseDetail,
      invalidatesTags: ["GoldLease", "DigitalMetals", "Customer"],
    }),
    listGoldLeases: builder.query<
      { items: GoldLeaseSummary[]; meta: { nextCursor: string | null; hasMore: boolean; limit: number } },
      { status?: string; customerId?: string; cursor?: string; limit?: number } | void
    >({
      query: (params) => ({ url: "/admin/gold-lease/leases", params: params ?? {}, mockKey: "goldLeaseList" }),
      transformResponse: (raw) => ({
        items: (contractPayload(raw) as GoldLeaseSummary[]) ?? [],
        meta: (contractMeta(raw) as { nextCursor: string | null; hasMore: boolean; limit: number }) ?? {
          nextCursor: null,
          hasMore: false,
          limit: 25,
        },
      }),
      providesTags: [{ type: "GoldLease", id: "list" }],
    }),
    getGoldLease: builder.query<GoldLeaseDetail, string>({
      query: (leaseId) => ({ url: `/admin/gold-lease/leases/${encodeURIComponent(leaseId)}`, mockKey: "goldLeaseDetail" }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseDetail,
      providesTags: (_r, _e, leaseId) => [{ type: "GoldLease", id: leaseId }],
    }),
    quoteGoldLeaseClose: builder.mutation<GoldLeaseCloseQuote, string>({
      query: (leaseId) => ({
        url: `/admin/gold-lease/leases/${encodeURIComponent(leaseId)}/close-quote`,
        method: "POST",
        body: {},
        mockKey: "goldLeaseCloseQuote",
      }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseCloseQuote,
    }),
    closeGoldLease: builder.mutation<GoldLeaseDetail, { leaseId: string; idempotencyKey: string; reason?: string }>({
      query: ({ leaseId, idempotencyKey, reason }) => ({
        url: `/admin/gold-lease/leases/${encodeURIComponent(leaseId)}/close`,
        method: "POST",
        body: reason ? { reason } : {},
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "goldLeaseClose",
      }),
      transformResponse: (raw) => contractPayload(raw) as GoldLeaseDetail,
      invalidatesTags: ["GoldLease", "DigitalMetals", "Customer"],
    }),
    listGoldLeaseReturnsDue: builder.query<
      { items: GoldLeaseReturnDueRow[]; meta: GoldLeaseReturnsDueMeta },
      { upTo?: string; cursor?: string; limit?: number } | void
    >({
      query: (params) => ({ url: "/admin/gold-lease/returns-due", params: params ?? {}, mockKey: "goldLeaseReturnsDue" }),
      transformResponse: (raw) => ({
        items: (contractPayload(raw) as GoldLeaseReturnDueRow[]) ?? [],
        meta: contractMeta(raw) as GoldLeaseReturnsDueMeta,
      }),
      providesTags: [{ type: "GoldLease", id: "returns-due" }],
    }),
    creditGoldLeaseLine: builder.mutation<
      { line: GoldLeaseLine; lease: GoldLeaseDetail },
      { lineId: string; idempotencyKey: string; remarks?: string }
    >({
      query: ({ lineId, idempotencyKey, remarks }) => ({
        url: `/admin/gold-lease/schedule-lines/${encodeURIComponent(lineId)}/credit`,
        method: "POST",
        body: remarks ? { remarks } : {},
        headers: { "X-Idempotency-Key": idempotencyKey },
        mockKey: "goldLeaseCredit",
      }),
      transformResponse: (raw) => contractPayload(raw) as { line: GoldLeaseLine; lease: GoldLeaseDetail },
      invalidatesTags: ["GoldLease", "DigitalMetals", "Customer"],
    }),
    listAiraSellQuotes: builder.query<
      { quotes: AiraSellQuoteRow[] },
      { status?: "NEW" | "CONTACTED" } | void
    >({
      query: (params) => ({ url: "/admin/aira/sell-quotes", params: params ?? {}, mockKey: "airaSellQuotes" }),
      transformResponse: (raw) => contractPayload(raw) as { quotes: AiraSellQuoteRow[] },
      providesTags: ["AiraSellQuote"],
    }),
    contactAiraSellQuote: builder.mutation<AiraSellQuoteRow, string>({
      query: (quoteId) => ({
        url: `/admin/aira/sell-quotes/${encodeURIComponent(quoteId)}/contact`,
        method: "POST",
        mockKey: "contactAiraSellQuote",
      }),
      transformResponse: (raw) => contractPayload(raw) as AiraSellQuoteRow,
      invalidatesTags: ["AiraSellQuote"],
    }),
  }),
});

type AiraSellQuoteRow = {
  id: string;
  mobile: string;
  grams: number;
  rateDate: string;
  ratePerGramRupees: number;
  goldValueRupees: string;
  serviceChargePercent: number;
  serviceChargeRupees: string;
  payoutRupees: string;
  status: "NEW" | "CONTACTED";
  createdAt: string;
  contactedAt: string | null;
};

export const {
  useLoginMutation,
  useLogoutMutation,
  useGetMeQuery,
  useLazyGetMeQuery,
  useRefreshTokenMutation,
  useForgotPasswordMutation,
  useVerifyPasswordResetOtpMutation,
  useResetPasswordWithTokenMutation,
  useChangePasswordMutation,
  useLogoutAllMutation,
  useGetDevicesQuery,
  useRevokeDeviceMutation,
  useSetPasswordMutation,
  useGetDashboardQuery,
  useGetAlertsQuery,
  useDismissAlertMutation,
  useGetCustomersQuery,
  useGetCustomerQuery,
  useGetCustomerSchemesQuery,
  useGetCustomerPaymentsQuery,
  useGetCustomerMessagesQuery,
  useGetCustomerEcommerceOrdersMetaQuery,
  useGetCustomerEcommerceOrdersQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useSetCustomerPasswordMutation,
  useVerifyCustomerKycMutation,
  useSubmitCustomerKycMutation,
  useUpdateCustomerNomineeMutation,
  useRemoveCustomerNomineeMutation,
  useBlockCustomerMutation,
  useUnblockCustomerMutation,
  useAddCustomerNoteMutation,
  useGetCustomerNomineeQuery,
  useGetCustomerStatementQuery,
  useLazyGetCustomerStatementQuery,
  useGetEnrollmentsQuery,
  useGetEnrollmentAnalyticsQuery,
  useGetEnrollmentQuery,
  useGetSchemeLedgerQuery,
  useGetSchemePassbookQuery,
  useLazyGetSchemePassbookQuery,
  useGetMaturityProjectionQuery,
  useGetSchemePaymentIntentsQuery,
  useRecomputeSchemeMutation,
  useApplyFlexibleLockMutation,
  useGetPayableRangeQuery,
  useGetSettlementPreviewQuery,
  useRedeemEnrollmentMutation,
  useClosePrematureEnrollmentMutation,
  useValidateEnrolmentMutation,
  useLazyCheckCustomerMobileQuery,
  useCreateEnrollmentMutation,
  useRecordPaymentMutation,
  useGetDuesQuery,
  useGetPaymentsQuery,
  useGetPaymentQuery,
  useGetPendingPaymentsQuery,
  useGetLateSuccessPaymentsQuery,
  useReversePaymentMutation,
  usePollPaymentStatusMutation,
  useReconcilePaymentMutation,
  useGetPaymentReceiptQuery,
  useLazyGetPaymentReceiptQuery,
  useGetPaymentPassbookImageQuery,
  useLazyGetPaymentPassbookImageQuery,
  useRegeneratePassbookImageMutation,
  useGetPaymentLinksQuery,
  useCancelPaymentLinkMutation,
  useGetCashOverviewQuery,
  useGetCashStaffBalancesQuery,
  useGetCashHandoversQuery,
  useGetCashReportQuery,
  useGetHandoverQuery,
  useUpdateHandoverMutation,
  useCreateAdminHandoverMutation,
  useCreateCashAdjustmentMutation,
  useGetMaturitiesQuery,
  useGetGlobalSearchQuery,
  useGetGoldRateCurrentQuery,
  useGetGoldRatesQuery,
  useGetGoldRateNotificationsQuery,
  useGetAutoRatesQuery,
  usePutAutoRatesMutation,
  useGetDigitalMetalsAutoRatesQuery,
  usePutDigitalMetalsAutoRatesMutation,
  useAddGoldRateMutation,
  useGetReportsQuery,
  useGetPlansQuery,
  useGetPlanQuery,
  useGetPlanStatsQuery,
  useCreatePlanMutation,
  usePatchPlanMutation,
  useActivatePlanMutation,
  useDeactivatePlanMutation,
  useDuplicatePlanMutation,
  useGetSettingsBrandingQuery,
  useGetSettingsProfileQuery,
  useGetSettingsOperationsQuery,
  useGetSubscriptionQuery,
  useGetAvailablePlansQuery,
  useGetSubscriptionInvoicesQuery,
  useLazyDownloadSubscriptionInvoiceQuery,
  useRequestSubscriptionUpgradeMutation,
  useGetAccessQuery,
  useGetAccessSummaryQuery,
  useGetStaffQuery,
  useGetBranchesQuery,
  useCreateStaffMutation,
  useCreateBranchMutation,
  useGetStaffDetailQuery,
  useGetStaffPerformanceSummaryQuery,
  useGetStaffPerformanceSectionQuery,
  usePatchStaffMutation,
  useActivateStaffMutation,
  useDeactivateStaffMutation,
  useResetStaffPasswordMutation,
  useTransferStaffBranchMutation,
  useGetBranchDetailQuery,
  useGetBranchPerformanceSummaryQuery,
  useGetBranchPerformanceSectionQuery,
  usePatchBranchMutation,
  useActivateBranchMutation,
  useDeactivateBranchMutation,
  useGetGrievancesQuery,
  useGetGrievanceQuery,
  useAssignGrievanceMutation,
  usePostGrievanceMessageMutation,
  useUpdateGrievanceStatusMutation,
  useUpdateGrievancePriorityMutation,
  useUpdateGrievanceMutation,
  usePreviewPushBroadcastAudienceMutation,
  usePresignPushUploadMutation,
  useCompletePushUploadMutation,
  useCreatePushBroadcastMutation,
  useGetPushBroadcastsQuery,
  usePatchSettingsProfileMutation,
  usePatchSettingsBrandingMutation,
  usePatchSettingsOperationsMutation,
  useGetEcommerceProductsQuery,
  useGetEcommerceCategoriesQuery,
  useGetEcommerceGoldRatesCurrentQuery,
  useGetEcommerceGoldRatesHistoryQuery,
  useGetEcommerceTaxSettingsQuery,
  useGetEcommerceProductQuery,
  useLazyGetEcommerceProductQuery,
  useCreateEcommerceCategoryMutation,
  usePatchEcommerceCategoryMutation,
  useArchiveEcommerceCategoryMutation,
  useGetEcommerceBannersQuery,
  useLazyGetEcommerceBannersQuery,
  useLazyGetEcommerceCategoriesQuery,
  useLazyGetEcommerceCategoryQuery,
  useLazyGetEcommerceProductsQuery,
  useCreateEcommerceBannerMutation,
  usePatchEcommerceBannerMutation,
  usePublishEcommerceBannerMutation,
  useUnpublishEcommerceBannerMutation,
  useArchiveEcommerceBannerMutation,
  useCreateEcommerceProductMutation,
  usePatchEcommerceProductMutation,
  usePublishEcommerceProductMutation,
  usePreviewEcommerceProductPromotionMutation,
  useSendEcommerceProductPromotionMutation,
  usePreviewEcommerceCategoryPromotionMutation,
  useSendEcommerceCategoryPromotionMutation,
  useGetEcommercePromotionCampaignsQuery,
  useGetEcommercePromotionCampaignQuery,
  useArchiveEcommerceProductMutation,
  usePreviewEcommerceProductPriceQuery,
  useLazyPreviewEcommerceProductPriceQuery,
  useSetEcommerceGoldRateMutation,
  useGetEcommerceBookingsQuery,
  useGetEcommerceBookingQuery,
  useBillEcommerceBookingMutation,
  useRequoteEcommerceBookingMutation,
  useCancelEcommerceBookingMutation,
  useRecordEcommerceBookingManualRefundMutation,
  useRetryEcommerceBookingRefundMutation,
  useGetEcommerceBookingPoliciesQuery,
  useGetEcommerceBookingPolicyAssignmentsQuery,
  useCreateEcommerceBookingPolicyDraftMutation,
  usePublishEcommerceBookingPolicyMutation,
  useSetEcommerceBookingPolicyAssignmentMutation,
  usePutEcommerceTaxSettingsMutation,
  useGetEcommerceInventoryQuery,
  usePatchEcommerceInventoryProductMutation,
  useAdjustEcommerceInventoryProductMutation,
  useGetEcommerceFulfilmentSettingsQuery,
  usePutEcommerceFulfilmentSettingsMutation,
  useGetEcommerceOrdersQuery,
  useGetEcommerceWorkspaceSummaryQuery,
  useGetDigitalMetalsCapabilityQuery,
  useGetDigitalMetalsWorkspaceQuery,
  useGetDigitalMetalsSettingsQuery,
  usePatchDigitalMetalsSettingsMutation,
  useGetDigitalMetalsRatesCurrentQuery,
  useGetDigitalMetalsRatesHistoryQuery,
  usePublishDigitalMetalsRateMutation,
  usePreviewDigitalMetalsQuoteMutation,
  useSetDigitalMetalsTenantPauseMutation,
  useGetDigitalMetalsOperationsWorkQueueQuery,
  useRetryDigitalMetalsOutboxEventMutation,
  useRetryDigitalMetalsDocumentFromOpsMutation,
  useGetDigitalMetalsCustomerWalletsQuery,
  useGetDigitalMetalsCustomerSummaryQuery,
  useGetDigitalMetalsDashboardSummaryQuery,
  useGetDigitalMetalsWalletTotalsQuery,
  useCreateDigitalMetalsCounterBuyQuoteMutation,
  usePlaceDigitalMetalsCounterBuyMutation,
  useCreateDigitalMetalsCounterSellQuoteMutation,
  usePlaceDigitalMetalsCounterSellMutation,
  useRecordDigitalMetalsSellCashPayoutMutation,
  useGetCustomerEcommerceSummaryQuery,
  useGetCustomerCounterOrderOptionsQuery,
  useCreateCustomerCounterOrderQuoteMutation,
  usePlaceCustomerCounterOrderMutation,
  useGetDigitalMetalsCustomerPassbookQuery,
  useGetDigitalMetalsBuyOrdersQuery,
  useGetDigitalMetalsBuyOrdersSummaryQuery,
  useGetDigitalMetalsBuyOrderQuery,
  useGetDigitalMetalsPaymentExceptionsQuery,
  useGetDigitalMetalsSellOrdersQuery,
  useGetDigitalMetalsSellOrdersSummaryQuery,
  useGetDigitalMetalsSellOrderQuery,
  useApproveDigitalMetalsSellOrderMutation,
  useRecordDigitalMetalsSellPaymentMutation,
  useGetDigitalMetalsCustomerBankDestinationsQuery,
  useGetDigitalMetalsBankVerificationQueueQuery,
  useVerifyDigitalMetalsBankDestinationMutation,
  useDisableDigitalMetalsBankDestinationMutation,
  useGetDigitalMetalsPayablesQuery,
  useGetDigitalMetalsPayoutsQuery,
  useGetDigitalMetalsPayoutQuery,
  useCreateDigitalMetalsPayoutMutation,
  useApproveDigitalMetalsPayoutMutation,
  useSubmitDigitalMetalsPayoutMutation,
  useRecordDigitalMetalsPayoutSettlementMutation,
  useRecordDigitalMetalsPayoutFailureMutation,
  useMarkDigitalMetalsPayoutUnknownMutation,
  useResolveDigitalMetalsPayoutUnknownMutation,
  useGetDigitalMetalsRedemptionCatalogueQuery,
  useCreateDigitalMetalsRedemptionCatalogItemMutation,
  usePatchDigitalMetalsRedemptionCatalogItemMutation,
  useGetDigitalMetalsRedemptionOrdersQuery,
  useGetDigitalMetalsRedemptionOrderQuery,
  useGetDigitalMetalsProcurementEntriesQuery,
  useGetDigitalMetalsProcurementEntryQuery,
  useCreateDigitalMetalsProcurementEntryMutation,
  useApproveDigitalMetalsProcurementEntryMutation,
  useFindDigitalMetalsDocumentBySubjectQuery,
  useRequestDigitalMetalsDocumentMutation,
  useRetryDigitalMetalsDocumentMutation,
  useGetDigitalMetalsDocumentDownloadUrlMutation,
  useGetDigitalMetalsHedgeLiveQuery,
  useGetDigitalMetalsHedgeDailyIndexQuery,
  useGetDigitalMetalsHedgeInvalidatedQuery,
  useCloseDigitalMetalsHedgeDayMutation,
  useGetDigitalMetalsRedemptionFulfilmentQueueQuery,
  useGetDigitalMetalsRedemptionChargeRefundsQuery,
  usePostDigitalMetalsRedemptionFulfilmentActionMutation,
  useGetDigitalMetalsCustomerRiskHoldsQuery,
  useResolveDigitalMetalsRiskHoldMutation,
  useGetEcommerceReportsQuery,
  useCreateEcommerceReportExportMutation,
  useGetDigitalMetalsReportsQuery,
  useCreateDigitalMetalsReportExportMutation,
  useGetEcommerceOrderQuery,
  useGetEcommerceOrderReturnsQuery,
  useLazyDownloadEcommerceOrderInvoiceQuery,
  useGetEcommerceOrderCancellationQuery,
  useDecideEcommerceOrderCancellationMutation,
  useInitiateEcommerceOrderCancellationMutation,
  useReleaseEcommerceSchemeBackingMutation,
  useRecordEcommerceCodCancellationManualRefundMutation,
  useGetEcommerceOrderPaymentAttemptsQuery,
  useGetEcommerceOrderPaymentAttemptEventsQuery,
  useGetEcommercePaymentExceptionsQuery,
  useGetPaymentsNeedingAttentionQuery,
  useGetEcommerceOrderEventsQuery,
  useGetEcommerceOrderPaymentExceptionRefundQuery,
  useInitiateEcommerceOrderPaymentExceptionRefundMutation,
  useRecordEcommerceOrderPaymentExceptionRefundManualMutation,
  useTransitionEcommerceOrderFulfilmentMutation,
  useShipEcommerceOrderMutation,
  useConfirmEcommerceOrderDeliveryMutation,
  useReadyEcommerceOrderForPickupMutation,
  useConfirmEcommercePickupCollectionMutation,
  useReissueEcommercePickupCodeMutation,
  usePatchEcommerceOrderDeliveryTrackingMutation,
  useGetEcommerceReturnRequestsQuery,
  useDecideEcommerceReturnRequestMutation,
  useRecordEcommerceReturnReceivedMutation,
  useRecordEcommerceReturnInspectionMutation,
  useCreateEcommerceReturnRefundCaseMutation,
  useRecordEcommerceReturnManualRefundMutation,
  useResolveEcommerceReturnRequestMutation,
  useAcceptEcommerceCodOrderMutation,
  useRejectEcommerceCodOrderMutation,
  useConfirmEcommerceCourierCodCollectionMutation,
  useGetEcommerceCourierCodSummaryQuery,
  useListCourierCodOrdersQuery,
  useListEcommerceCodRemittanceBatchesQuery,
  useCreateEcommerceCodRemittanceBatchMutation,
  useGetEcommerceCodRemittanceBatchQuery,
  useAddEcommerceCodRemittanceBatchLineMutation,
  useReconcileEcommerceCodRemittanceBatchMutation,
  useRecordEcommerceCourierMoneyReceivedMutation,
  useRetryEcommerceOrderPaymentAttemptReconcileMutation,
  usePreviewPlanScheduleMutation,
  useCreatePaymentLinkMutation,
  useGetOverduesQuery,
  useCreateReportExportMutation,
  useGetExportStatusQuery,
  useLazyGetExportStatusQuery,
  useGetCustomerAnalyticsQuery,
  useGetRedemptionsQuery,
  useApproveRedemptionMutation,
  useCompleteRedemptionMutation,
  useReleaseRedemptionHandoverOtpMutation,
  useGetRedemptionQuery,
  useRejectRedemptionMutation,
  useGetRedemptionReceiptQuery,
  useGetStaffCashDetailQuery,
  useGetEntityAuditQuery,
  useAcceptHandoverMutation,
  useRejectHandoverMutation,
  useResolveHandoverDiscrepancyMutation,
  useGetAuditQuery,
  useLazyGetAuditQuery,
  useGetNavBadgesQuery,
  useLazyGetRedemptionReceiptQuery,
  useGetSettingsQuery,
  useInitiatePaymentRefundMutation,
  useGetPostSettlementRefundCasesQuery,
  useGetPostSettlementRefundCaseQuery,
  useResolvePostSettlementRefundCaseMutation,
  useListPaymentRefundsQuery,
  useReconcilePaymentRefundMutation,
  useReleasePaymentRefundReservationMutation,
  useGetGatewaySettlementRunsQuery,
  useGetBrandingThemeQuery,
  useGetStaffNotificationsQuery,
  useMarkStaffNotificationReadMutation,
  useMarkAllStaffNotificationsReadMutation,
  useGetOnlinePaymentsSummaryQuery,
  useGetOtpUsageQuery,
  useGetOtpEventsQuery,
  useGetDataBackupQuery,
  useSaveDataBackupMutation,
  useRunDataBackupNowMutation,
  useDownloadDataBackupMutation,
  useRevokeDataBackupLinkMutation,
  useGetGatewayAccountsQuery,
  useGetGatewaySettlementMismatchesQuery,
  useUploadGatewaySettlementMutation,
  useResolveGatewaySettlementMismatchMutation,
  useReopenGatewaySettlementMismatchMutation,
  useGetDashboardActivityQuery,
  useGetCollectionsSummaryQuery,
  useGetSubscriptionUsageQuery,
  useGetDefaultersQuery,
  useGetFlexibleLocksQuery,
  useGetDuesCountQuery,
  useGetMaturitiesCalendarQuery,
  useListExportsQuery,
  usePresignUploadMutation,
  usePresignEcommerceUploadMutation,
  useCompleteEcommerceUploadMutation,
  useCompleteUploadMutation,
  useGetUploadDownloadQuery,
  useGetEcommerceUploadDownloadQuery,
  useLazyGetEcommerceUploadDownloadQuery,
  useLazyGetUploadDownloadQuery,
  useAssistantChatMutation,
  useListAssistantConversationsQuery,
  useLazyListAssistantConversationsQuery,
  useLazyListAssistantMessagesQuery,
  useDeleteAssistantConversationMutation,
  useGetGoldLeaseSummaryQuery,
  useGetGoldLeaseSettingsQuery,
  usePatchGoldLeaseSettingsMutation,
  useGetGoldLeaseCustomerOverviewQuery,
  useQuoteGoldLeaseMutation,
  useCreateGoldLeaseMutation,
  useListGoldLeasesQuery,
  useGetGoldLeaseQuery,
  useQuoteGoldLeaseCloseMutation,
  useCloseGoldLeaseMutation,
  useListGoldLeaseReturnsDueQuery,
  useCreditGoldLeaseLineMutation,
  useListAiraSellQuotesQuery,
  useContactAiraSellQuoteMutation,
} = adminApi;
