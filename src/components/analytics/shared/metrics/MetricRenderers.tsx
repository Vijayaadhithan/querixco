import { Distribution } from "../Distribution";
import { ActivityGraph } from "../ActivityGraph";
import { useState, Component, type ErrorInfo, type ReactNode } from "react";

import { formatMetricValue, humanizeKey } from "@/features/analytics/lib/format";
import type { MetricPayload } from "@/features/analytics/model/types";

type MetricRenderer = (props: { metric: MetricPayload; title: string }) => ReactNode;

function primitiveEntries(
  metric: MetricPayload,
): Array<[string, string | number | boolean | null]> {
  return Object.entries(metric).filter(
    (entry): entry is [string, string | number | boolean | null] =>
      !["title", "chart_type"].includes(entry[0]) &&
      (entry[1] === null ||
        typeof entry[1] === "string" ||
        typeof entry[1] === "number" ||
        typeof entry[1] === "boolean"),
  );
}

function StatMetric({ metric }: { metric: MetricPayload; title: string }) {
  const entries = primitiveEntries(metric);
  if (!entries.length) return <MetricEmpty />;
  const [primary, ...rest] = entries;

  return (
    <>
      <p className="mt-5 text-3xl font-semibold tracking-tight text-workspace-ink">
        {formatMetricValue(primary[1], primary[0])}
      </p>
      <p className="mt-1 text-xs uppercase tracking-wide text-workspace-muted">
        {humanizeKey(primary[0])}
      </p>
      {rest.length > 0 && (
        <dl className="mt-5 grid gap-3 border-t border-workspace-line pt-4">
          {rest.map(([key, value]) => (
            <div key={key} className="flex items-start justify-between gap-4 text-sm">
              <dt className="text-workspace-muted">{humanizeKey(key)}</dt>
              <dd className="text-right font-medium text-workspace-ink">
                {formatMetricValue(value, key)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

function labelsAndValues(metric: MetricPayload): { labels: string[]; values: number[] } | null {
  if (!Array.isArray(metric.labels) || !Array.isArray(metric.values)) return null;
  const labels = metric.labels.map(String);
  const values = metric.values.map(Number);
  if (
    labels.length !== values.length ||
    !labels.length ||
    !values.length ||
    values.some((value) => !Number.isFinite(value))
  ) {
    return null;
  }
  return { labels, values };
}

function ShowAll({
  expanded,
  toggle,
  count,
  limit,
}: {
  expanded: boolean;
  toggle: () => void;
  count: number;
  limit: number;
}) {
  return count > limit ? (
    <button className="analytics-secondary-link" aria-expanded={expanded} onClick={toggle}>
      {expanded ? "Show fewer" : "View all " + count}
    </button>
  ) : null;
}
function BarMetric({ metric, title }: { metric: MetricPayload; title: string }) {
  const [expanded, setExpanded] = useState(false);
  const data = labelsAndValues(metric);
  if (Array.isArray(metric.labels) && !metric.labels.length) return <MetricEmpty />;
  if (!data) {
    if (Array.isArray(metric.data)) return <TableMetric metric={metric} title={title} />;
    if (isObject(metric.data) && Object.values(metric.data).some(isObject))
      return <ComparisonTableMetric metric={metric} title={title} />;
    return <GenericMetric metric={metric} title={title} />;
  }
  if (metric.chart_type === "line" && data.values.every((v) => v >= 0)) {
    const series = [{ name: "Value", values: data.values }];
    return (
      <>
        <ActivityGraph
          report
          counts={series}
          graph={{
            title: "Trend",
            chart_type: "line",
            granularity: "day",
            timezone: "UTC",
            ...data,
            series,
          }}
        />
        {typeof metric.note === "string" && <p className="analytics-small-note">{metric.note}</p>}
      </>
    );
  }
  if (
    (metric.chart_type === "doughnut" || metric.chart_type === "stacked_bar") &&
    data.labels.length <= 6 &&
    data.values.every((v) => v >= 0)
  ) {
    const items = data.labels.map((label, i) => ({
      label: humanizeKey(label),
      value: data.values[i],
    }));
    if (metric.chart_type === "doughnut")
      return (
        <>
          <Distribution items={items} caption="Total" />
          {typeof metric.note === "string" && <p className="analytics-small-note">{metric.note}</p>}
        </>
      );
    const sum = data.values.reduce((a, b) => a + b, 0);
    if (!sum) return <MetricEmpty />;
    return (
      <div className="analytics-stacked">
        <div>
          {items.map((item, i) => (
            <span key={i} style={{ width: (item.value / sum) * 100 + "%" }} />
          ))}
        </div>
        {items.map((item, i) => (
          <p key={i}>
            <i />
            {item.label}
            <strong>{formatMetricValue(item.value)}</strong>
          </p>
        ))}
      </div>
    );
  }
  const max = data.values.reduce((a, v) => Math.max(a, Math.abs(v)), 1);

  return (
    <div className="mt-5 space-y-3">
      {data.labels.slice(0, expanded ? undefined : 6).map((label, index) => {
        const value = data.values[index] ?? 0;
        return (
          <div key={`${label}-${index}`}>
            <div className="mb-1.5 flex items-start justify-between gap-3 text-xs">
              <span className="min-w-0 break-words text-workspace-body">{label}</span>
              <span className="shrink-0 font-medium text-workspace-ink">
                {formatMetricValue(value)}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-workspace-wash">
              <div
                className="qx-metric-bar h-full rounded-full bg-workspace-blue"
                style={{ width: `${(Math.abs(value) / max) * 100}%` }}
                aria-hidden="true"
              />
            </div>
          </div>
        );
      })}
      <ShowAll
        expanded={expanded}
        toggle={() => setExpanded(!expanded)}
        count={data.labels.length}
        limit={6}
      />
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>Label</th>
            <th>Value</th>
          </tr>
        </thead>
        <tbody>
          {data.labels.map((label, index) => (
            <tr key={`${label}-accessible-${index}`}>
              <td>{label}</td>
              <td>{formatMetricValue(data.values[index])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {typeof metric.note === "string" && metric.note && (
        <p className="text-xs leading-5 text-workspace-muted">{metric.note}</p>
      )}
    </div>
  );
}

function ListMetric({ metric, title }: { metric: MetricPayload; title: string }) {
  const [expanded, setExpanded] = useState(false);
  const list = Object.values(metric).find(Array.isArray);
  if (!list?.length) return <GenericMetric metric={metric} title={title} />;

  return (
    <ol className="mt-5 space-y-2">
      {list.slice(0, expanded ? undefined : 8).map((item, index) => (
        <li
          key={index}
          className="flex gap-3 rounded-md border border-workspace-line bg-workspace-surface px-3 py-2.5 text-sm"
        >
          <span className="text-workspace-muted">{index + 1}</span>
          <span className="min-w-0 break-words text-workspace-ink">
            {typeof item === "object" ? compactObject(item) : formatMetricValue(item)}
          </span>
        </li>
      ))}
      {list.length > 8 && (
        <li>
          <ShowAll
            expanded={expanded}
            toggle={() => setExpanded(!expanded)}
            count={list.length}
            limit={8}
          />
        </li>
      )}
    </ol>
  );
}

function ComparisonTableMetric({ metric, title }: { metric: MetricPayload; title: string }) {
  if (!isObject(metric.data)) return <GenericMetric metric={metric} title={title} />;
  const rows = Object.entries(metric.data).filter(
    (entry): entry is [string, Record<string, unknown>] => isObject(entry[1]),
  );
  if (!rows.length) return <MetricEmpty />;

  const columns = Array.from(
    new Set(rows.flatMap(([, row]) => Object.keys(row).filter((key) => isPrimitive(row[key])))),
  );

  return (
    <>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-workspace-line text-xs uppercase tracking-wide text-workspace-muted">
              <th scope="col" className="pb-3 pr-5 font-medium">
                Item
              </th>
              {columns.map((column) => (
                <th key={column} scope="col" className="px-3 pb-3 text-right font-medium">
                  {humanizeKey(column)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, row]) => (
              <tr key={label} className="border-b border-workspace-line last:border-0">
                <th scope="row" className="py-3 pr-5 font-medium text-workspace-ink">
                  {humanizeKey(label)}
                </th>
                {columns.map((column) => (
                  <td key={column} className="px-3 py-3 text-right text-workspace-body">
                    {formatMetricValue(row[column], column)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {typeof metric.note === "string" && metric.note && (
        <p className="mt-3 text-xs leading-5 text-workspace-muted">{metric.note}</p>
      )}
    </>
  );
}

function MultipleTables({ metric, title }: { metric: MetricPayload; title: string }) {
  const groups = Object.entries(metric).filter(([, value]) => Array.isArray(value));
  if (!groups.length) return <TableMetric metric={metric} title={title} />;
  return (
    <>
      {groups.map(([name, data]) => (
        <section className="mt-5" key={name}>
          <h4>{humanizeKey(name)}</h4>
          <TableMetric title={humanizeKey(name)} metric={{ data }} />
        </section>
      ))}
    </>
  );
}
function TableMetric({ metric, title }: { metric: MetricPayload; title: string }) {
  const [expanded, setExpanded] = useState(false);
  const [sort, setSort] = useState({ column: "", desc: false });
  if (!Array.isArray(metric.data)) return <GenericMetric metric={metric} title={title} />;
  const rows = metric.data.filter(isObject);
  if (!rows.length) return <MetricEmpty />;
  const listingTypes = rows.every(
    (row) => typeof row.ad_type === "string" && typeof row.searches === "number",
  );
  const maximum = listingTypes ? Math.max(1, ...rows.map((row) => Number(row.searches))) : 1;
  if (sort.column)
    rows.sort((a, b) => {
      const x = a[sort.column],
        y = b[sort.column];
      return (
        (sort.desc ? -1 : 1) *
        (typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true }))
      );
    });
  const columns = Array.from(
    new Set(rows.flatMap((row) => Object.keys(row).filter((key) => isPrimitive(row[key])))),
  );

  return (
    <>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-workspace-line text-xs uppercase tracking-wide text-workspace-muted">
              {columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  aria-sort={
                    sort.column === column ? (sort.desc ? "descending" : "ascending") : "none"
                  }
                  className="pb-3 pr-5 font-medium"
                >
                  <button
                    onClick={() =>
                      setSort({
                        column,
                        desc:
                          column === sort.column ? !sort.desc : typeof rows[0][column] === "number",
                      })
                    }
                  >
                    {humanizeKey(column)} {sort.column === column ? (sort.desc ? "↓" : "↑") : "↕"}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, expanded ? undefined : 8).map((row, index) => (
              <tr key={index} className="border-b border-workspace-line last:border-0">
                {columns.map((column) => (
                  <td key={column} className="py-3 pr-5 text-workspace-ink">
                    {tableCellValue(row[column], column)}
                    {listingTypes && column === "searches" && (
                      <div aria-hidden="true" className="mt-1 h-1.5 rounded-full bg-workspace-wash">
                        <div
                          className="h-full rounded-full bg-workspace-blue"
                          style={{ width: (Number(row[column]) / maximum) * 100 + "%" }}
                        />
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ShowAll
        expanded={expanded}
        toggle={() => setExpanded(!expanded)}
        count={rows.length}
        limit={8}
      />
      {typeof metric.note === "string" && metric.note && (
        <p className="mt-3 text-xs leading-5 text-workspace-muted">{metric.note}</p>
      )}
    </>
  );
}

function ClassificationCoverageMetric({ metric, title }: { metric: MetricPayload; title: string }) {
  const coverage = finiteNumber(metric.coverage_rate) ?? 0;
  const percent = Math.max(0, Math.min(100, coverage));
  const rows = Array.isArray(metric.top_unclassified)
    ? metric.top_unclassified.filter(isObject)
    : [];

  return (
    <>
      <div className="mt-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-3xl font-semibold tracking-tight text-workspace-ink">
              {formatMetricValue(coverage, "coverage_rate")}
            </p>
            <p className="mt-1 text-xs uppercase tracking-wide text-workspace-muted">
              Searches matched to a category
            </p>
          </div>
          <dl className="text-right text-xs text-workspace-muted">
            <div>
              <dt className="inline">Matched: </dt>
              <dd className="inline font-medium text-workspace-ink">
                {formatMetricValue(metric.classified)}
              </dd>
            </div>
            <div>
              <dt className="inline">Not matched: </dt>
              <dd className="inline font-medium text-workspace-ink">
                {formatMetricValue(metric.unclassified)}
              </dd>
            </div>
          </dl>
        </div>
        <div
          className="mt-4 h-3 overflow-hidden rounded-full bg-workspace-wash"
          role="progressbar"
          aria-label={title}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
        >
          <div
            className="qx-metric-bar h-full rounded-full bg-workspace-blue"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
      {rows.length > 0 && (
        <div className="mt-5 border-t border-workspace-line pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-workspace-muted">
            Common unmatched searches
          </p>
          <ol className="mt-3 space-y-2">
            {rows.map((row, index) => (
              <li key={index} className="flex items-start justify-between gap-4 text-sm">
                <span className="min-w-0 break-words text-workspace-body">
                  {formatMetricValue(row.query)}
                </span>
                <span className="shrink-0 font-medium text-workspace-ink">
                  {formatMetricValue(row.searches)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {typeof metric.note === "string" && metric.note && (
        <p className="mt-3 text-xs leading-5 text-workspace-muted">{metric.note}</p>
      )}
    </>
  );
}

function GenericMetric({ metric, title }: { metric: MetricPayload; title: string }) {
  const entries = Object.entries(metric).filter(([key]) => !["title", "chart_type"].includes(key));
  if (!entries.length) return <MetricEmpty />;

  return (
    <div className="mt-5 overflow-x-auto">
      <table className="w-full min-w-[280px] text-left text-sm">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr className="border-b border-workspace-line text-xs uppercase tracking-wide text-workspace-muted">
            <th scope="col" className="pb-2 pr-4 font-medium">
              Measure
            </th>
            <th scope="col" className="pb-2 font-medium">
              Value
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([key, value]) => (
            <tr key={key} className="border-b border-workspace-line last:border-0">
              <th scope="row" className="py-2.5 pr-4 font-normal text-workspace-muted">
                {humanizeKey(key)}
              </th>
              <td className="py-2.5 text-workspace-ink">{displayValue(value, key)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function displayValue(value: unknown, key: string): string {
  if (Array.isArray(value)) {
    if (!value.length) return "No data";
    return value
      .slice(0, 6)
      .map((item) => compactObject(item))
      .join(" · ");
  }
  if (typeof value === "object" && value !== null) return compactObject(value);
  return formatMetricValue(value, key);
}

function compactObject(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value !== "object") return formatMetricValue(value);
  return Object.entries(value)
    .slice(0, 5)
    .map(([key, item]) => `${humanizeKey(key)}: ${formatMetricValue(item, key)}`)
    .join(", ");
}

function tableCellValue(value: unknown, key: string): string {
  if (typeof value === "string" && ["ad_type", "outcome", "request_kind"].includes(key)) {
    return humanizeKey(value);
  }
  return formatMetricValue(value, key);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPrimitive(value: unknown): boolean {
  return value === null || ["string", "number", "boolean"].includes(typeof value);
}

function MetricEmpty() {
  return (
    <p className="mt-5 text-sm text-workspace-muted">No data is available for this metric yet.</p>
  );
}

const metricRenderers: Record<string, MetricRenderer> = {
  stat: StatMetric,
  stats_card: StatMetric,
  bar: BarMetric,
  grouped_bar: BarMetric,
  stacked_bar: BarMetric,
  doughnut: BarMetric,
  line: BarMetric,
  list: ListMetric,
  table: TableMetric,
  tables: MultipleTables,
  classification_coverage: ClassificationCoverageMetric,
  comparison_table: ComparisonTableMetric,
};

class MetricBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Isolate the failing metric without logging protected response data.
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="mt-5 text-sm text-workspace-warning">This metric could not be displayed.</p>
      );
    }
    return this.props.children;
  }
}

export function MetricCardContent({ metric, title }: { metric: MetricPayload; title: string }) {
  const Renderer = metricRenderers[metric.chart_type ?? ""] ?? GenericMetric;
  return (
    <MetricBoundary>
      <Renderer metric={metric} title={title} />
    </MetricBoundary>
  );
}
