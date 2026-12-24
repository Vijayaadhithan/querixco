import { CompanyActivity } from "../company/CompanyActivity";
import { ActivityGraph } from "./ActivityGraph";
import { Activity, ArrowUpRight, CircleX, Clock3, SearchX } from "lucide-react";
import { DashboardModule } from "./DashboardModule";
import { formatMetricValue, humanizeKey } from "@/features/analytics/lib/format";
import type {
  AnalyticsAudience,
  AnalyticsDashboard,
  DashboardMainGraph,
  InternalDashboardOverview,
  QueryOutcome,
} from "@/features/analytics/model/types";
export type HistoryLink = (
  outcome?: QueryOutcome,
  interval?: { from: string; to: string },
  phrase?: string,
  textOnly?: boolean,
) => string | undefined;
export function DashboardActivityOverview({
  dashboard,
  audience,
  mode,
  queryHref,
  slowestHref,
}: {
  dashboard: AnalyticsDashboard;
  audience: AnalyticsAudience;
  mode: string;
  slowestHref?: string;
  queryHref: HistoryLink;
}) {
  const internal = audience === "internal";
  const summary = dashboard.filtered_overview.summary;
  if (!internal && "searches" in summary)
    return (
      <CompanyActivity dashboard={dashboard} summary={summary} mode={mode} queryHref={queryHref} />
    );
  if (!internal || !("requests" in summary))
    return <p role="alert">Activity summary unavailable.</p>;
  const operational = dashboard.filtered_overview as InternalDashboardOverview;
  const cards: {
    label: string;
    value: number;
    icon: typeof Activity;
    href?: string;
    key?: string;
    link?: string;
    detail?: string;
  }[] = [
    {
      link: "Review requests",
      label: "Requests",
      value: summary.requests,
      icon: Activity,
      href: queryHref(),
    },
    {
      label: "Failed requests",
      link: "Investigate failures",
      value: summary.failed_outcomes ?? summary.failed,
      icon: CircleX,
      href: queryHref("failure"),
    },
    {
      label: "P95 response time",
      value: summary.p95_latency_ms,
      key: "latency_ms",
      icon: Clock3,
      link: "View slowest requests",
      href: slowestHref,
    },
    {
      label: "Requests with no results",
      detail: humanizeKey(
        dashboard.filtering.applied.request_scope === "all"
          ? "all_activity"
          : dashboard.filtering.applied.request_scope,
      ),
      link: "Review these requests",
      value: summary.zero_results,
      icon: SearchX,
      href: queryHref("zero_result"),
    },
  ];
  return (
    <section className="mt-6 space-y-6" aria-label="Activity results">
      {mode === "overview" && (
        <>
          <div className="analytics-summary-grid">
            {cards.map(({ label, value, key, icon: Icon, href, link, detail }) => (
              <article className="qx-summary-card analytics-summary-card" key={label}>
                <div>
                  <span>{label}</span>
                  <Icon size={16} aria-hidden="true" />
                </div>
                <strong>{formatMetricValue(value, key ?? "value")}</strong>
                {detail && <small className="text-workspace-muted">{detail}</small>}
                {href && (
                  <a href={href} aria-label={`${link} · ${label.toLowerCase()}`}>
                    {link} <ArrowUpRight size={14} />
                  </a>
                )}
              </article>
            ))}
          </div>
          <p className="analytics-small-note">
            P95 is the response time within which 95% of measured requests completed.
          </p>
          <RequestTrends graph={dashboard.filtered_overview.main_graph} queryHref={queryHref} />
        </>
      )}
      {mode === "activity" && (
        <>
          <DashboardModule
            title="Activity breakdowns"
            eyebrow="For the selected activity"
            metrics={dashboard.filtered_overview.breakdowns}
          />
        </>
      )}
      {mode === "performance" && internal && (
        <>
          <div className="analytics-summary-grid">
            {[
              ["Success rate", operational.summary.success_rate, "rate"],
              ["P50 response time", operational.summary.p50_latency_ms, "latency_ms"],
              ["P95 response time", operational.summary.p95_latency_ms, "latency_ms"],
              ["P99 response time", operational.summary.p99_latency_ms, "latency_ms"],
            ].map(([label, value, key]) => (
              <article className="analytics-summary-card" key={String(label)}>
                <span>{label}</span>
                <strong>{formatMetricValue(value, String(key))}</strong>
              </article>
            ))}
          </div>
          {slowestHref && (
            <a className="analytics-secondary-link" href={slowestHref}>
              View slowest requests <ArrowUpRight size={14} />
            </a>
          )}
          <DashboardModule
            title="Stage latency"
            eyebrow="For the selected activity"
            metrics={{ stage_latency: operational.stage_latency }}
          />
        </>
      )}
      {mode === "usage" && (
        <>
          <article className="analytics-summary-card">
            <span>Provider API calls</span>
            <strong>{formatMetricValue(summary.downstream_api_calls)}</strong>
          </article>
          <TokenUsage overview={operational} />
        </>
      )}
    </section>
  );
}

function RequestTrends({
  graph,
  queryHref,
}: {
  graph: DashboardMainGraph;
  queryHref: HistoryLink;
}) {
  const total = graph.series.find((s) => s.name === "Requests");
  const failure =
    graph.series.find((s) => s.name === "Failed outcomes") ??
    graph.series.find((s) => s.name === "Failed");
  if (!total || !failure) return <ActivityGraph graph={graph} />;
  const rate = total.values.map((n, i) => (n > 0 ? (failure.values[i] * 100) / n : NaN));
  return (
    <>
      <ActivityGraph
        counts={[total]}
        graph={{ ...graph, title: "Request volume", series: [total] }}
      />
      <ActivityGraph
        percent
        compact
        graph={{
          ...graph,
          title: "Failure rate",
          series: [{ name: "Failed requests", values: rate }],
        }}
        counts={[total, failure]}
        intervalLink={(i) =>
          graph.intervals?.[i] ? queryHref("failure", graph.intervals[i]) : undefined
        }
        linkLabel="Open failed requests"
      />
    </>
  );
}
function TokenUsage({ overview }: { overview: InternalDashboardOverview }) {
  const usage = overview.token_usage_by_operation;
  const operations = Object.entries(usage.data);

  return (
    <section aria-labelledby="operation-token-heading">
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-workspace-blue">
          Provider telemetry
        </p>
        <h3 id="operation-token-heading" className="mt-2 text-xl font-semibold text-workspace-ink">
          Reported token usage by operation
        </h3>
        {usage.note && <p className="mt-1 text-xs leading-5 text-workspace-muted">{usage.note}</p>}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {operations.length === 0 && (
          <p className="rounded-lg border border-dashed border-workspace-line p-5 text-sm text-workspace-muted lg:col-span-3">
            No provider token usage matches the current filters.
          </p>
        )}
        {operations.map(([operation, row]) => {
          const coverage = row.attempts ? row.attempts_with_reported_tokens / row.attempts : null;
          return (
            <article
              key={operation}
              className="rounded-lg border border-workspace-line bg-workspace-surface p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <h4 className="font-semibold text-workspace-ink">
                  {operation.toLowerCase() === "llm" ? "LLM" : humanizeKey(operation)}
                </h4>
                <span className="rounded-full bg-workspace-tint px-2.5 py-1 text-xs text-workspace-blue">
                  {row.api_calls.toLocaleString()} calls
                </span>
              </div>
              {row.attempts_with_reported_tokens === 0 && row.total_tokens === 0 ? (
                <p className="mt-4 text-sm text-workspace-body">
                  {row.api_calls || row.attempts ? "Token usage unreported" : "No calls"}
                </p>
              ) : (
                <>
                  <p className="mt-4 text-3xl font-semibold tracking-tight text-workspace-ink">
                    {row.total_tokens.toLocaleString()}
                  </p>
                  <p className="mt-1 text-xs uppercase tracking-wide text-workspace-muted">
                    Total tokens
                  </p>
                  <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-workspace-line pt-4 text-sm">
                    <TokenMeasure label="Input" value={row.input_tokens} />
                    <TokenMeasure label="Output" value={row.output_tokens} />
                    <TokenMeasure label="Thought" value={row.thought_tokens} />
                    <TokenMeasure label="Coverage" value={coverage} valueKey="coverage_fraction" />
                  </dl>
                </>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function TokenMeasure({
  label,
  value,
  valueKey = "value",
}: {
  label: string;
  value: number | null;
  valueKey?: string;
}) {
  return (
    <div>
      <dt className="text-xs text-workspace-muted">{label}</dt>
      <dd className="mt-1 font-medium text-workspace-ink">{formatMetricValue(value, valueKey)}</dd>
    </div>
  );
}
