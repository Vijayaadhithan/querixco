type AnalyticsRole = "company_user" | "internal_admin";

export type AnalyticsAudience = "company" | "internal";

type AnalyticsPrincipal = {
  username: string;
  role: AnalyticsRole;
  company_id: string | null;
};

export type AnalyticsSession = {
  user: AnalyticsPrincipal;
  expires_at: string;
};

export type AnalyticsModule =
  | "search_intelligence"
  | "individual_queries"
  | "deep_analytics"
  | "market_intelligence"
  | "api_performance";

type MetricChartType =
  | "bar"
  | "classification_coverage"
  | "comparison_table"
  | "doughnut"
  | "grouped_bar"
  | "line"
  | "list"
  | "stacked_bar"
  | "stat"
  | "stats_card"
  | "table"
  | "tables";

export type MetricPayload = {
  title?: string;
  chart_type?: MetricChartType | string;
  [key: string]: unknown;
};

export type MetricModulePayload = Record<string, MetricPayload>;

export type SnapshotSummary = {
  generated_at: string;
  source_watermark: string | null;
  source_rows: Record<string, number>;
  refresh_schedule: string;
};

export type AnalyticsDashboard = {
  metadata: {
    schema_version: string;
    company_id: string;
    generated_at: string;
    refresh_schedule: string;
    source_rows: Record<string, number>;
    audience: "company" | "internal";
    modules: AnalyticsModule[];
    metric_counts: Record<string, number>;
    individual_query_count: number;
    metric_definitions?: Record<string, MetricDefinition>;
  };
  business_overview?: CompanyBusinessOverview;
  search_intelligence?: MetricModulePayload;
  deep_analytics?: MetricModulePayload;
  market_intelligence?: MetricModulePayload;
  api_performance?: MetricModulePayload;
  filtered_insights?: MetricModulePayload;
  filtering: DashboardFiltering;
  filtered_overview: CompanyDashboardOverview | InternalDashboardOverview;
  snapshot: SnapshotSummary;
};

export type MetricDefinition = {
  question: string;
  description: string;
  group: string;
  group_label: string;
  scope: "company_snapshot" | "internal_telemetry" | string;
  sources: string[];
  available: boolean;
  unavailable_reason: string | null;
};

export type CompanyBusinessOverview = {
  scope: string;
  total_users: number;
  active_users: number;
  total_listings: number;
  active_listings: number;
  active_sellers: number;
  cities_with_active_supply: number;
  recorded_demand: number;
  fulfilled_demand: number;
  zero_result_demand: number;
  failed_requests: number;
  fulfillment_rate: number;
};

export type DashboardPeriod = "24h" | "7d" | "30d" | "90d" | "all" | "custom";
type DashboardRequestScope = "all" | "text_search" | "browse";

export type DashboardFilterValue = {
  period: DashboardPeriod;
  requestScope: DashboardRequestScope;
  outcome: QueryOutcome | "";
  category: string;
  language: string;
  cityId: string;
  adType: string;
  executionPath: string;
  provider: string;
  operation: string;
  from: string;
  to: string;
};

type DashboardAppliedFilters = {
  period: DashboardPeriod;
  request_scope: DashboardRequestScope;
  from: string | null;
  to: string | null;
  timezone: string;
  outcome: QueryOutcome | null;
  category: string | null;
  language: string | null;
  city: string | null;
  city_id: number | null;
  ad_type: string | null;
  execution_path?: string | null;
  provider?: string | null;
  operation?: string | null;
};

type DashboardCityOption = { id: number; label: string };

export type DashboardAvailableFilters = {
  periods: DashboardPeriod[];
  request_scopes: DashboardRequestScope[];
  outcomes: string[];
  categories: string[];
  languages: string[];
  cities: string[];
  city_options: DashboardCityOption[];
  ad_types: string[];
  execution_paths?: string[];
  providers?: string[];
  operations?: string[];
};

type DashboardFiltering = {
  applied: DashboardAppliedFilters;
  available: DashboardAvailableFilters;
  scope: {
    filtered_overview: string;
    snapshot_modules: string;
    city_semantics: string;
  };
  matched_records: number;
  total_records: number;
};

type DashboardGraphSeries = { name: string; values: number[] };

export type DashboardMainGraph = {
  title: string;
  chart_type: "line";
  intervals?: { from: string; to: string }[];
  granularity: "hour" | "day" | "week";
  timezone: string;
  labels: string[];
  values: number[];
  series: DashboardGraphSeries[];
};

type DashboardBreakdowns = Record<string, MetricPayload>;

type CompanyDashboardOverview = {
  summary: {
    all_requests?: number;
    browse_requests?: number;
    browse_fulfilled?: number;
    browse_zero_results?: number;
    browse_failures?: number;
    searches: number;
    fulfilled: number;
    zero_results: number;
    failures: number;
    fulfillment_rate: number;
    average_returned_results: number;
    average_total_results: number;
  };
  breakdowns: DashboardBreakdowns;
  main_graph: DashboardMainGraph;
};

type OperationTokenUsage = {
  attempts: number;
  api_calls: number;
  attempts_with_reported_tokens: number;
  input_tokens: number;
  output_tokens: number;
  thought_tokens: number;
  total_tokens: number;
};

export type InternalDashboardOverview = {
  summary: {
    requests: number;
    successful: number;
    failed: number;
    failed_outcomes?: number;
    zero_results: number;
    success_rate: number;
    average_latency_ms: number;
    p50_latency_ms: number;
    p95_latency_ms: number;
    p99_latency_ms: number;
    downstream_api_calls: number;
    plan_cache_hit_rate: number | null;
    result_cache_hit_rate: number | null;
  };
  token_usage_by_operation: {
    title: string;
    chart_type: "comparison_table";
    note: string;
    data: Record<string, OperationTokenUsage>;
  };
  breakdowns: DashboardBreakdowns;
  stage_latency: MetricPayload;
  main_graph: DashboardMainGraph;
};

type CompanyInventoryItem = {
  company_id: string;
  endpoint_slug: string;
  has_snapshot: boolean;
  snapshot: SnapshotSummary | null;
  latest_run: Record<string, unknown> | null;
  refresh_schedule: string;
};

export type CompanyInventory = {
  companies: CompanyInventoryItem[];
  refresh_schedule: string;
};

type QueryRecordBase = {
  search_id: number | string | null;
  request_id: string;
  query: string;
  normalized_query: string;
  request_kind: "text_search" | "filtered_browse" | "catalogue_browse";
  created_at: string;
  word_count: number;
  categories: string[];
  brands: string[];
  locations: string[];
  language: string | null;
  rental_duration: string | null;
  flags: Record<string, boolean | string | number | null>;
  filters?: Record<string, string | number | boolean | null>;
  outcome: "fulfilled" | "zero_result" | "failure" | "telemetry_missing";
  ai_enrichment?: Record<string, unknown>;
};

export type CompanyQueryRecord = QueryRecordBase & {
  search: {
    status: string | null;
    result_count: number | null;
    total_results: number | null;
  };
};

type InternalQueryCache = {
  plan_hit: boolean | null;
  result_hit: boolean | null;
};

type InternalStageTimings = Record<string, number | null>;

type InternalQueryPerformance = {
  server_duration_ms: number | null;
  total_server_duration_ms: number | null;
  measurement_scope: string | null;
  timing_semantics: string | null;
  execution_path: string | null;
  cache: InternalQueryCache | null;
  stages_ms: InternalStageTimings | null;
  downstream_api_calls: number | null;
  attempt_count: number | null;
  successful_attempt_count: number | null;
  failed_attempt_count: number | null;
};

type InternalTokenUsage = {
  input_tokens: number | null;
  output_tokens: number | null;
  thought_tokens: number | null;
  total_tokens: number | null;
  tokens_per_result: number | null;
};

type InternalApiTelemetry = {
  status?: string | null;
  execution_path?: string | null;
  result_count?: number | null;
  total_results?: number | null;
  duration_ms?: number | null;
  api_call_count?: number | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  thought_tokens?: number | null;
  total_tokens?: number | null;
  tokens_per_result?: number | null;
  [key: string]: unknown;
};

export type InternalQueryAttempt = {
  attempt_number?: number | null;
  provider?: string | null;
  model?: string | null;
  operation?: string | null;
  status?: string | null;
  api_calls?: number | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  thought_tokens?: number | null;
  total_tokens?: number | null;
  duration_ms?: number | null;
  failure_reason?: string | null;
};

export type InternalQueryRecord = QueryRecordBase & {
  performance: InternalQueryPerformance | null;
  token_usage: InternalTokenUsage | null;
  api: InternalApiTelemetry | null;
  attempts: InternalQueryAttempt[];
  diagnostics?: InternalQueryDiagnostics;
};

type InternalQueryDiagnostics = {
  code: string;
  explanation: string;
  route_reason: string | null;
  explicit_filters: Record<string, unknown>;
  inferred_filters: Record<string, unknown>;
  ignored_filter_names: string[];
  candidate_funnel: Record<string, number>;
  filter_attribution?: {
    evidence_complete: boolean;
    diagnosis: string;
    counterfactual_counts: Record<string, number>;
    blocking_filters: string[];
  };
  evidence_complete: boolean;
};

type QueryFacetOption = { id: number; label: string };

export type QueryFacets = {
  request_kinds: string[];
  cities: QueryFacetOption[];
  subcategories: QueryFacetOption[];
  ad_types: string[];
  diagnostic_codes: string[];
};

export type QueryPage<T> = {
  company_id: string;
  items: T[];
  returned: number;
  has_more: boolean;
  next_cursor: string | null;
  sorting?: {
    sort_by: QuerySortBy;
    sort_direction: QuerySortDirection;
  };
  facets?: QueryFacets;
};

export type QueryOutcome = CompanyQueryRecord["outcome"];
export type QuerySortBy =
  "created_at" | "results" | "outcome" | "execution_path" | "duration" | "tokens";
export type QuerySortDirection = "asc" | "desc";

export type QueryFilters = {
  exactPhrase?: boolean;
  sortBy: QuerySortBy;
  sortDirection: QuerySortDirection;
  query: string;
  outcome: QueryOutcome | "";
  category: string;
  executionPath: string;
  language: string;
  includeFilteredResults: boolean;
  requestKind: string;
  cityId: string;
  subcategoryId: string;
  adType: string;
  diagnosticCode: string;
  hasFilters: boolean;
  exactFrom?: string;
  exactTo?: string;
  from: string;
  to: string;
};
