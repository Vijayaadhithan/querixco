import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  SearchX,
  MousePointerClick,
  Layers3,
  AlertCircle,
} from "lucide-react";
import { ActivityGraph } from "../shared/ActivityGraph";
import type { HistoryLink } from "../shared/DashboardActivityOverview";
import { DashboardModule } from "../shared/DashboardModule";
import { Distribution } from "../shared/Distribution";
import { MetricCardContent } from "../shared/metrics/MetricRenderers";
import type { AnalyticsDashboard, MetricModulePayload } from "@/features/analytics/model/types";
import { formatMetricValue } from "@/features/analytics/lib/format";

type Summary = Extract<AnalyticsDashboard["filtered_overview"]["summary"], { searches: number }>;
type Props = {
  dashboard: AnalyticsDashboard;
  summary: Summary;
  mode: string;
  queryHref: HistoryLink;
};

export function CompanyActivity({ dashboard, summary: s, mode, queryHref }: Props) {
  const scope = dashboard.filtering.applied.request_scope;
  const graph = dashboard.filtered_overview.main_graph;
  const browse = scope === "browse";
  const text = scope === "text_search";
  const insights = dashboard.filtered_insights ?? {};
  const breakdowns = dashboard.filtered_overview.breakdowns;
  const find = (name: string) => graph.series.find((row) => row.name.toLowerCase() === name);
  const searches = find("text searches"),
    browsing = find("catalogue/filter browse"),
    zero = find("zero result");
  if (!dashboard.filtering.matched_records)
    return (
      <div className="analytics-selection-notice" role="status">
        <strong>No matching activity</strong>
        <p>Try a wider date range or clear a filter.</p>
      </div>
    );
  if (mode === "activity") {
    const metrics: MetricModulePayload = {};
    for (const [id, item] of Object.entries(breakdowns)) {
      if (
        (browse && ["categories", "languages", "outcomes"].includes(id)) ||
        (text && id === "browse_outcomes")
      )
        continue;
      metrics[id] =
        id === "languages"
          ? { ...item, chart_type: "doughnut" }
          : id === "request_kinds"
            ? { ...item, chart_type: "stacked_bar" }
            : item;
    }
    const demand = { ...insights };
    if (browse) delete demand.filtered_no_result_phrases;
    return (
      <section className="mt-5 space-y-6">
        {!browse && searches && zero && (
          <ActivityGraph
            percent
            counts={[searches, zero]}
            graph={{
              ...graph,
              title: "Text searches without results",
              series: [
                {
                  name: "No-results rate",
                  values: searches.values.map((v, i) => (v > 0 ? (zero.values[i] * 100) / v : NaN)),
                },
              ],
            }}
            intervalLink={(i) =>
              graph.intervals?.[i]
                ? queryHref("zero_result", graph.intervals[i], undefined, true)
                : undefined
            }
            linkLabel="Review searches"
          />
        )}
        <DashboardModule
          title="Activity breakdown"
          eyebrow={formatMetricValue(dashboard.filtering.matched_records) + " matching requests"}
          metrics={metrics}
        />
        {Object.keys(demand).length > 0 && (
          <DashboardModule title="Customer demand" eyebrow="Selected activity" metrics={demand} />
        )}
      </section>
    );
  }
  const total = text
    ? s.searches
    : browse
      ? (s.browse_requests ?? dashboard.filtering.matched_records)
      : (s.all_requests ?? dashboard.filtering.matched_records);
  const combine = (searchValue: number, browseValue?: number) =>
    text || (!browse && total === s.searches)
      ? searchValue
      : browseValue === undefined
        ? null
        : browse
          ? browseValue
          : searchValue + browseValue;
  const found = combine(s.fulfilled, s.browse_fulfilled);
  const missed = combine(s.zero_results, s.browse_zero_results);
  const failed = combine(s.failures, s.browse_failures);
  const rate = found !== null && total > 0 ? (found / total) * 100 : null;
  const outcomes = [
    { label: "Results found", value: found ?? 0, color: "#079779", href: queryHref("fulfilled") },
    { label: "No results", value: missed ?? 0, color: "#eda438", href: queryHref("zero_result") },
    { label: "Failed", value: failed ?? 0, color: "#d24958", href: queryHref("failure") },
    {
      label: "Unreported",
      value: total - (found ?? 0) - (missed ?? 0) - (failed ?? 0),
      color: "#91a1b8",
      href: undefined,
    },
  ].filter((item) => item.value > 0);
  const cards = [
    {
      label: text ? "Text searches" : browse ? "Browse requests" : "Total activity",
      value: total,
      icon: Activity,
      href: queryHref(),
      hint: text ? "Search requests" : browse ? "Catalog and filters" : "Searches and browsing",
    },
    {
      label: "Results found",
      value: rate === null ? "—" : rate.toFixed(1) + "%",
      icon: CheckCircle2,
      href: queryHref("fulfilled"),
      hint: found === null ? "Unavailable" : formatMetricValue(found) + " with results",
    },
    {
      label: "No results",
      value: missed,
      icon: SearchX,
      href: queryHref("zero_result"),
      hint:
        missed !== null && total
          ? ((missed / total) * 100).toFixed(1) + "% of activity"
          : "Unavailable",
    },
    text
      ? {
          label: "Avg. results",
          value: s.average_returned_results,
          icon: Layers3,
          hint: "Per text search",
          href: undefined,
        }
      : browse
        ? {
            label: "Failures",
            value: failed,
            icon: AlertCircle,
            hint: "Technical errors",
            href: undefined,
          }
        : {
            label: "Text searches",
            value: s.searches,
            icon: MousePointerClick,
            href: queryHref(undefined, undefined, undefined, true),
            hint: ((s.searches / total) * 100).toFixed(1) + "% of activity",
          },
  ];
  const volume = (text ? [searches, find("fulfilled")] : browse ? [browsing] : [searches, browsing])
    .filter((item) => item !== undefined)
    .map((item) => (item === browsing ? { ...item, name: "Browsing" } : item));
  const series =
    volume.length === (browse ? 1 : 2) ? volume : [{ name: "Activity", values: graph.values }];
  const categories =
    insights.filtered_catalog_demand ?? (!browse ? breakdowns.categories : undefined);
  const phrases = insights.filtered_no_result_phrases?.data;
  const unmet = insights.filtered_unmet_demand?.data;
  const usePhrases = !browse && Array.isArray(phrases) && phrases.length > 0;
  const rows = usePhrases
    ? phrases
    : Array.isArray(unmet)
      ? unmet.filter((row) => row?.zero_results > 0)
      : [];
  return (
    <section className="analytics-overview" aria-label="Activity results">
      <div className="analytics-summary-grid">
        {cards.map(({ label, value, icon: Icon, href, hint }) => (
          <article key={label} className="analytics-summary-card">
            <div>
              <span>{label}</span>
              <Icon size={17} aria-hidden="true" />
            </div>
            <strong>{formatMetricValue(value)}</strong>
            {href ? (
              <a href={href} aria-label={"Review " + label.toLowerCase()}>
                {hint}
                <ArrowUpRight size={13} />
              </a>
            ) : (
              <small>{hint}</small>
            )}
          </article>
        ))}
      </div>
      <div className="analytics-demand-grid">
        <ActivityGraph
          graph={{
            ...graph,
            title: browse ? "Browsing trend" : text ? "Search trend" : "Activity trend",
            series,
          }}
          counts={series}
          intervalLink={(i) =>
            graph.intervals?.[i] ? queryHref(undefined, graph.intervals[i]) : undefined
          }
          linkLabel="View history"
        />
        <article className="analytics-panel">
          <h3>Outcomes</h3>
          <p>Share of selected activity</p>
          {found === null || missed === null || failed === null ? (
            <p>Outcome counts unavailable.</p>
          ) : (
            <Distribution
              items={outcomes}
              caption="with results"
              totalLabel={rate === null ? "—" : rate.toFixed(1) + "%"}
            />
          )}
        </article>
      </div>
      <div className="analytics-pair">
        <article className="analytics-panel">
          <h3>Top categories</h3>
          <p>Most requested in this selection</p>
          {categories &&
          Array.isArray(categories.labels) &&
          Array.isArray(categories.values) &&
          categories.labels.length ? (
            <MetricCardContent
              title="Top categories"
              metric={{
                ...categories,
                chart_type: "bar",
                labels: categories.labels.slice(0, 5),
                values: categories.values.slice(0, 5),
              }}
            />
          ) : (
            <p>No categories recorded.</p>
          )}
        </article>
        <article className="analytics-panel analytics-ranking">
          <h3>{usePhrases ? "Text searches without results" : "Missed demand"}</h3>
          <p>{usePhrases ? "Most frequent phrases" : "No results by category and city"}</p>
          <ol>
            {rows.slice(0, 5).map((row, i) => {
              const href =
                usePhrases && row.query.length <= 1000
                  ? queryHref("zero_result", undefined, row.query)
                  : undefined;
              const label = usePhrases
                ? row.query
                : [row.category, row.city].filter(Boolean).join(" · ");
              return (
                <li key={i}>
                  {href ? <a href={href}>{label}</a> : <span>{label}</span>}
                  <strong>{formatMetricValue(usePhrases ? row.count : row.zero_results)}</strong>
                </li>
              );
            })}
          </ol>
          {!rows.length && (
            <p>
              {missed === 0
                ? "No empty results in this selection."
                : "No ranked demand data available."}
            </p>
          )}
        </article>
      </div>
    </section>
  );
}
