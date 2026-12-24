import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { DashboardActivityOverview } from "./DashboardActivityOverview";
import { DashboardFilters } from "./DashboardFilters";
import { DashboardModule } from "./DashboardModule";
import { SnapshotBadge } from "./SnapshotBadge";
import { CompanyBusinessOverview } from "@/components/analytics/company/CompanyBusinessOverview";
import { formatDateTime, humanizeKey } from "@/features/analytics/lib/format";
import { dashboardViews, queryDrilldown } from "@/features/analytics/lib/navigation";
import type {
  AnalyticsDashboard,
  AnalyticsModule,
  DashboardFilterValue,
  MetricModulePayload,
  QueryOutcome,
} from "@/features/analytics/model/types";

type Props = {
  dashboard: AnalyticsDashboard;
  company: string;
  audience: "company" | "internal";
  status?: Record<string, unknown>;
  filters: DashboardFilterValue;
  isFetching: boolean;
  stale: boolean;
  view: string;
  onViewChange: (view: string) => void;
  currentHref: string;
  onFiltersChange: (next: DashboardFilterValue) => void;
  onFiltersReset: () => void;
};
export function DashboardView({
  dashboard,
  company,
  audience,
  status,
  filters,
  isFetching,
  stale,
  view,
  onViewChange,
  currentHref,
  onFiltersChange,
  onFiltersReset,
}: Props) {
  const [reportsOpen, setReportsOpen] = useState(false);
  const internal = audience === "internal";
  const catalog = view === "catalog" || view === "marketplace";
  const title = Object.entries(dashboardViews(audience)).find(([id]) => id === view)?.[1];
  const drill = queryDrilldown(dashboard, company, audience, currentHref);
  const queryHref = (
    outcome?: QueryOutcome,
    interval?: { from: string; to: string },
    phrase?: string,
    textOnly = false,
  ) =>
    stale
      ? undefined
      : queryDrilldown(dashboard, company, audience, currentHref, outcome, {
          textSearchMetric: !internal && (textOnly || Boolean(phrase)),
          interval,
          phrase,
        }).href;
  const applied = dashboard.filtering.applied;
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <header className="analytics-page-heading">
        <div>
          <h1>{title}</h1>
          <p>
            {catalog
              ? "Latest company snapshot · Activity filters don’t apply here."
              : internal
                ? "Monitor requests, response times and provider activity."
                : view === "activity"
                  ? "Explore demand by category, location and listing type."
                  : "See how often customers find results."}
          </p>
        </div>
        <SnapshotBadge snapshot={dashboard.snapshot} status={status} />
      </header>
      {!catalog && (
        <DashboardFilters
          audience={audience}
          value={filters}
          available={dashboard.filtering.available}
          isFetching={isFetching}
          onChange={onFiltersChange}
          onReset={onFiltersReset}
        />
      )}
      {!catalog && stale && (
        <div role="status" className="analytics-selection-notice">
          <strong>
            {isFetching ? "Updating your selection…" : "The new selection could not be loaded."}
          </strong>
          <p>
            Displayed results still cover{" "}
            {applied.from ? formatDateTime(applied.from) : "all recorded time"}
            {applied.to ? ` to ${formatDateTime(applied.to)}` : ""} ·{" "}
            {humanizeKey(applied.request_scope)}
            {applied.outcome ? ` · ${humanizeKey(applied.outcome)}` : ""}.
          </p>
          <p>
            {[
              applied.category,
              applied.language,
              applied.city,
              applied.city_id != null ? `City ID ${applied.city_id}` : null,
              applied.ad_type,
              applied.execution_path,
              applied.provider,
              applied.operation,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      )}
      {view === "marketplace" ? (
        dashboard.business_overview ? (
          <CompanyBusinessOverview overview={dashboard.business_overview} />
        ) : (
          <p className="analytics-selection-notice">
            Marketplace totals are unavailable for this snapshot.
          </p>
        )
      ) : view === "catalog" ? (
        <SnapshotReports dashboard={dashboard} />
      ) : (
        <>
          <DashboardActivityOverview
            dashboard={dashboard}
            audience={audience}
            mode={view}
            slowestHref={
              internal && !stale
                ? queryDrilldown(dashboard, company, audience, currentHref, undefined, {
                    sortBy: "duration",
                  }).href
                : undefined
            }
            queryHref={queryHref}
          />
          {!stale && drill.reason && <p className="analytics-small-note">{drill.reason}</p>}
          <div className="analytics-overview-actions">
            {view === "overview" && (
              <button
                onClick={() => {
                  onViewChange("activity");
                  window.scrollTo(0, 0);
                }}
              >
                {internal ? "Explore activity breakdowns" : "Explore search insights"}
                <ArrowRight size={15} />
              </button>
            )}
            {!stale && drill.href && (
              <a href={drill.href}>
                Open matching {internal ? "requests" : "history"}
                <ArrowRight size={15} />
              </a>
            )}
          </div>
          {internal && (view === "performance" || view === "usage") && (
            <details
              className="analytics-snapshot-reports"
              onToggle={(event) => setReportsOpen(event.currentTarget.open)}
            >
              <summary>Additional operational reports · latest snapshot</summary>
              <p className="analytics-small-note">
                These reports are independent of activity filters.
              </p>
              {reportsOpen && <SnapshotReports dashboard={dashboard} />}
            </details>
          )}
        </>
      )}
      {internal && (
        <details className="analytics-technical">
          <summary>Technical report information</summary>
          <p>Snapshot schema: {dashboard.metadata.schema_version}</p>
          <p>Refresh schedule: {dashboard.metadata.refresh_schedule}</p>
        </details>
      )}
    </main>
  );
}
function SnapshotReports({ dashboard }: { dashboard: AnalyticsDashboard }) {
  const groups = new Map<string, { id: string; label: string; metrics: MetricModulePayload }>();
  for (const module of dashboard.metadata.modules) {
    if (module === "individual_queries") continue;
    const metrics = dashboard[module as Exclude<AnalyticsModule, "individual_queries">];
    if (!metrics) continue;
    for (const [id, metric] of Object.entries(metrics)) {
      const definition = dashboard.metadata.metric_definitions?.[id];
      const groupId = definition?.group || module;
      const group = groups.get(groupId) ?? {
        id: groupId,
        label: definition?.group_label || humanizeKey(module),
        metrics: {},
      };
      group.metrics[id] = metric;
      groups.set(groupId, group);
    }
  }
  const reports = [...groups.values()];
  const [selected, setSelected] = useState("");
  const active = reports.find((item) => item.id === selected) ?? reports[0];
  return (
    <section className="mt-8">
      {active ? (
        <>
          <div className="analytics-reports" role="group" aria-label="Select report">
            {reports.map((item) => (
              <button
                key={item.id}
                aria-pressed={active.id === item.id}
                onClick={() => setSelected(item.id)}
              >
                {item.label} <span>{Object.keys(item.metrics).length}</span>
              </button>
            ))}
          </div>
          <DashboardModule
            key={active.id}
            title={active.label}
            eyebrow="Latest snapshot"
            metrics={active.metrics}
            definitions={dashboard.metadata.metric_definitions}
          />
        </>
      ) : (
        <p className="analytics-selection-notice">No completed reports are available yet.</p>
      )}
    </section>
  );
}
