import type {
  AnalyticsDashboard,
  AnalyticsAudience,
  AnalyticsSession,
  CompanyInventory,
  CompanyQueryRecord,
  DashboardFilterValue,
  InternalQueryRecord,
  QueryFilters,
  QueryPage,
} from "../model/types";
import { AnalyticsCompanyMismatchError } from "../lib/query-isolation";
import { analyticsRequest } from "./client";
import {
  decodeAnalyticsSession,
  decodeCompanyInventory,
  decodeCompanyQueryPage,
  decodeDashboard,
  decodeInternalQueryPage,
  decodeLogout,
  decodeRecord,
  decodeQueryFacets,
} from "./validate";

function authEndpoint(audience: AnalyticsAudience, action: "login" | "me" | "logout"): string {
  return `/api/v1/analytics/${audience}/auth/${action}`;
}

export function login(
  audience: AnalyticsAudience,
  username: string,
  password: string,
  company?: string,
): Promise<AnalyticsSession> {
  if (audience === "company" && !company) {
    throw new Error("A company endpoint is required for company analytics login.");
  }
  const endpoint =
    audience === "company"
      ? `/api/v1/${encodeURIComponent(company ?? "")}/analytics/auth/login`
      : authEndpoint(audience, "login");
  return analyticsRequest<AnalyticsSession>(endpoint, decodeAnalyticsSession, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
}

export function getSession(
  audience: AnalyticsAudience,
  signal?: AbortSignal,
): Promise<AnalyticsSession> {
  return analyticsRequest<AnalyticsSession>(authEndpoint(audience, "me"), decodeAnalyticsSession, {
    signal,
  });
}

export function logout(audience: AnalyticsAudience): Promise<{ logged_out: boolean }> {
  return analyticsRequest<{ logged_out: boolean }>(authEndpoint(audience, "logout"), decodeLogout, {
    method: "POST",
  });
}

export function getCompanyDashboard(
  company: string,
  filters: DashboardFilterValue,
  signal?: AbortSignal,
): Promise<AnalyticsDashboard> {
  return analyticsRequest<AnalyticsDashboard>(
    `/api/v1/${encodeURIComponent(company)}/analytics/dashboard?${dashboardQueryString(filters, false)}`,
    decodeDashboard,
    { signal },
  );
}

export function getCompanyStatus(
  company: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  return analyticsRequest<Record<string, unknown>>(
    `/api/v1/${encodeURIComponent(company)}/analytics/status`,
    decodeRecord,
    { signal },
  );
}

export function getInternalCompanies(signal?: AbortSignal): Promise<CompanyInventory> {
  return analyticsRequest<CompanyInventory>(
    "/api/v1/admin/analytics/companies",
    decodeCompanyInventory,
    { signal },
  );
}

export function getInternalDashboard(
  company: string,
  filters: DashboardFilterValue,
  signal?: AbortSignal,
): Promise<AnalyticsDashboard> {
  return analyticsRequest<AnalyticsDashboard>(
    `/api/v1/admin/analytics/${encodeURIComponent(company)}/dashboard?${dashboardQueryString(filters, true)}`,
    decodeDashboard,
    { signal },
  );
}

function dashboardQueryString(filters: DashboardFilterValue, internal: boolean): string {
  const params = new URLSearchParams({
    period: filters.period,
    request_scope: filters.requestScope,
  });

  if (filters.outcome) params.set("outcome", filters.outcome);
  if (filters.category) params.set("category", filters.category.slice(0, 191));
  if (filters.language) params.set("language", filters.language.slice(0, 64));
  if (filters.cityId) params.set("city_id", filters.cityId);
  if (filters.adType) params.set("ad_type", filters.adType.slice(0, 64));
  if (filters.from) params.set("from", dateBoundary(filters.from, "start"));
  if (filters.to) params.set("to", dateBoundary(filters.to, "end"));
  if (internal) {
    if (filters.executionPath) {
      params.set("execution_path", filters.executionPath.slice(0, 128));
    }
    if (filters.provider) params.set("provider", filters.provider.slice(0, 128));
    if (filters.operation) params.set("operation", filters.operation.slice(0, 128));
  }

  return params.toString();
}

function queryString(filters: QueryFilters, cursor: string | null, includeFacets = true): string {
  const params = new URLSearchParams({
    limit: "50",
    sort_by: filters.sortBy,
    sort_direction: filters.sortDirection,
  });

  if (cursor) params.set("cursor", cursor);
  if (cursor || !includeFacets) params.set("include_facets", "false");
  if (filters.exactPhrase && filters.query) params.set("exact_phrase", "true");
  if (filters.query) params.set("query", filters.query.slice(0, 1000));
  if (filters.outcome) params.set("outcome", filters.outcome);
  if (filters.category) params.set("category", filters.category.slice(0, 191));
  if (filters.executionPath) {
    params.set("execution_path", filters.executionPath.slice(0, 128));
  }
  if (filters.language) params.set("language", filters.language.slice(0, 64));
  if (filters.includeFilteredResults) params.set("include_filtered_results", "true");
  if (filters.requestKind) params.set("request_kind", filters.requestKind.slice(0, 64));
  if (filters.cityId) params.set("city_id", filters.cityId);
  if (filters.subcategoryId) params.set("subcategory_id", filters.subcategoryId);
  if (filters.adType) params.set("ad_type", filters.adType.slice(0, 64));
  if (filters.diagnosticCode) {
    params.set("diagnostic_code", filters.diagnosticCode.slice(0, 128));
  }
  if (filters.hasFilters) params.set("has_filters", "true");
  if (filters.exactFrom) params.set("from", filters.exactFrom);
  else if (filters.from) params.set("from", dateBoundary(filters.from, "start"));
  if (filters.exactTo) params.set("to", filters.exactTo);
  else if (filters.to) params.set("to", dateBoundary(filters.to, "end"));

  return params.toString();
}

function dateBoundary(value: string, boundary: "start" | "end"): string {
  const time = boundary === "start" ? "00:00:00.000" : "23:59:59.999";
  return new Date(`${value}T${time}`).toISOString();
}

export function getCompanyQueries(
  company: string,
  filters: QueryFilters,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<QueryPage<CompanyQueryRecord>> {
  return analyticsRequest<QueryPage<CompanyQueryRecord>>(
    `/api/v1/${encodeURIComponent(company)}/analytics/queries?${queryString(filters, cursor)}`,
    companyQueryDecoder(company, decodeCompanyQueryPage),
    { signal },
  );
}

export function getInternalQueries(
  company: string,
  filters: QueryFilters,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<QueryPage<InternalQueryRecord>> {
  return analyticsRequest<QueryPage<InternalQueryRecord>>(
    `/api/v1/admin/analytics/${encodeURIComponent(company)}/queries?${queryString(filters, cursor, false)}`,
    companyQueryDecoder(company, decodeInternalQueryPage),
    { signal },
  );
}

export function getInternalQueryFacets(company: string, signal?: AbortSignal) {
  return analyticsRequest(
    `/api/v1/admin/analytics/${encodeURIComponent(company)}/query-facets`,
    (value) => {
      const result = decodeRecord(value);
      if (result.company_id !== company) throw new AnalyticsCompanyMismatchError();
      return decodeQueryFacets(result.facets);
    },
    { signal },
  );
}

function companyQueryDecoder<T>(
  company: string,
  decode: (value: unknown) => QueryPage<T>,
): (value: unknown) => QueryPage<T> {
  return (value) => {
    const page = decode(value);
    if (page.company_id !== company) {
      throw new AnalyticsCompanyMismatchError();
    }
    return page;
  };
}
