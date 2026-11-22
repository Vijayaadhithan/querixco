import type { ReactNode } from "react";
import { ActivityGraph } from "./ActivityGraph";
import { Activity, ArrowUpRight, CheckCircle2, CircleX, Clock3, SearchX } from "lucide-react";
import { DashboardModule } from "./DashboardModule";
import { formatMetricValue, humanizeKey } from "@/features/analytics/lib/format";
import type {
  AnalyticsAudience,
  AnalyticsDashboard,
  DashboardMainGraph,
  InternalDashboardOverview,
  QueryOutcome,
} from "@/features/analytics/model/types";
type HistoryLink = (
  outcome?: QueryOutcome,
  interval?: { from: string; to: string },
  phrase?: string,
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
  const operational = dashboard.filtered_overview as InternalDashboardOverview;
  const cards: {
    label: string;
    value: number;
    icon: typeof Activity;
    href?: string;
    key?: string;
    link?: string;
    detail?: string;
  }[] =
    "searches" in summary
      ? [
          {
            link: "Review searches",
            label: "Searches",
            value: summary.searches,
            icon: Activity,
            href: queryHref(),
          },
          {
            label: "Searches returning results",
            link: "Review successful searches",
            value: summary.fulfillment_rate,
            key: "rate",
            icon: CheckCircle2,
            href: queryHref("fulfilled"),
          },
          {
            label: "Searches with no results",
            link: "Review these searches",
            detail:
              summary.searches > 0
                ? new Intl.NumberFormat(undefined, {
                    style: "percent",
                    maximumFractionDigits: 1,
                  }).format(summary.zero_results / summary.searches) + " of searches"
                : undefined,
            value: summary.zero_results,
            icon: SearchX,
            href: queryHref("zero_result"),
          },
          {
            label: "Average results returned",
            value: summary.average_returned_results,
            icon: Activity,
          },
        ]
      : [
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
            {internal
              ? "P95 is the server response time within which 95% of measured requests completed."
              : "Results found means a search returned products; it does not measure purchases."}
          </p>
          {internal ? (
            <RequestTrends graph={dashboard.filtered_overview.main_graph} queryHref={queryHref} />
          ) : (
            <SearchTrends
              graph={dashboard.filtered_overview.main_graph}
              queryHref={queryHref}
              ranked={<PhraseRanking dashboard={dashboard} queryHref={queryHref} />}
            />
          )}
        </>
      )}
      {mode === "activity" && (
        <>
          <h2 className="text-2xl text-workspace-ink">
            {internal ? "Request activity" : "Search activity"}
          </h2>
          <p className="analytics-small-note">
            {dashboard.filtering.matched_records.toLocaleString()} matching records out of{" "}
            {dashboard.filtering.total_records.toLocaleString()} available.
          </p>
          {internal ? (
            <RequestTrends graph={dashboard.filtered_overview.main_graph} queryHref={queryHref} />
          ) : (
            <SearchTrends graph={dashboard.filtered_overview.main_graph} queryHref={queryHref} />
          )}
          <DashboardModule
            title="Activity breakdowns"
            eyebrow="For the selected activity"
            metrics={dashboard.filtered_overview.breakdowns}
          />
        </>
      )}
      {mode === "performance" && internal && (
        <>
          <h2 className="text-2xl text-workspace-ink">Performance & usage</h2>
          <div className="analytics-summary-grid">
            {[
              ["Success rate", operational.summary.success_rate, "rate"],
              ["P50 response time", operational.summary.p50_latency_ms, "latency_ms"],
              ["P95 response time", operational.summary.p95_latency_ms, "latency_ms"],
              ["Provider API calls", operational.summary.downstream_api_calls, "value"],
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
          <TokenUsage overview={operational} />
        </>
      )}
    </section>
  );
}

function PhraseRanking({
  dashboard,
  queryHref,
}: {
  dashboard: AnalyticsDashboard;
  queryHref: HistoryLink;
}) {
  const data = dashboard.filtered_insights?.filtered_no_result_phrases?.data;
  if (!Array.isArray(data)) return null;
  return (
    <section className="analytics-ranking">
      <h3>Top searches with no results</h3>
      {data.length ? (
        <ol>
          {data.slice(0, 5).map(({ query, count }) => {
            const href =
              query.length <= 1000 ? queryHref("zero_result", undefined, query) : undefined;
            return (
              <li key={query}>
                {href ? <a href={href}>{query}</a> : <span>{query}</span>}
                <strong>{count.toLocaleString()}</strong>
              </li>
            );
          })}
        </ol>
      ) : (
        <p>No recorded phrases in this selection.</p>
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
      <ActivityGraph graph={{ ...graph, title: "Request volume", series: [total] }} />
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
function SearchTrends({
  graph,
  queryHref,
  ranked,
}: {
  graph: DashboardMainGraph;
  queryHref: HistoryLink;
  ranked?: ReactNode;
}) {
  const find = (name: string) => graph.series.find((series) => series.name.toLowerCase() === name);
  const searches = find("text searches");
  const zero = find("zero result");
  if (!searches || !zero) return <ActivityGraph graph={graph} />;
  const volume = [searches, find("fulfilled")].filter((item) => item !== undefined);
  const rate = searches.values.map((count, i) =>
    count > 0 && Number.isFinite(zero.values[i]) ? (zero.values[i] * 100) / count : NaN,
  );
  const total = find("all search activity");
  return (
    <>
      <div className="analytics-demand-grid">
        <ActivityGraph
          graph={{
            ...graph,
            title: "No-results rate over time",
            series: [{ name: "Share of text searches", values: rate }],
          }}
          percent
          counts={[searches, zero]}
          intervalLink={(i) =>
            graph.intervals?.[i] ? queryHref("zero_result", graph.intervals[i]) : undefined
          }
          linkLabel="Open no-result searches"
        />
        {ranked}
      </div>
      <ActivityGraph graph={{ ...graph, title: "Text search volume", series: volume }} />
      {total && (
        <details className="analytics-snapshot-reports">
          <summary>Overall search activity</summary>
          <ActivityGraph graph={{ ...graph, title: "Overall search activity", series: [total] }} />
        </details>
      )}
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
                    <TokenMeasure label="Coverage" value={coverage} valueKey="rate" />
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
