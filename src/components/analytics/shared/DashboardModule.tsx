import { MetricCardContent } from "./metrics/MetricRenderers";
import { humanizeKey } from "@/features/analytics/lib/format";
import type { MetricDefinition, MetricModulePayload } from "@/features/analytics/model/types";

type DashboardModuleProps = {
  title: string;
  metrics: MetricModulePayload;
  eyebrow?: string;
  definitions?: Record<string, MetricDefinition>;
};

export function DashboardModule({
  title,
  metrics,
  eyebrow = "Latest report",
  definitions = {},
}: DashboardModuleProps) {
  const entries = Object.entries(metrics);
  const headingId = `module-${title.replaceAll(" ", "-").toLowerCase()}`;

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-workspace-blue">
            {eyebrow}
          </p>
          <h2 id={headingId} className="mt-2 text-2xl font-semibold text-workspace-ink">
            {title}
          </h2>
        </div>
        <span className="text-xs text-workspace-muted">
          {entries.length} {entries.length === 1 ? "metric" : "metrics"}
        </span>
      </div>

      {entries.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {entries.map(([metricId, metric]) => {
            const metricTitle = metric.title || humanizeKey(metricId);
            const definition = definitions[metricId];
            return (
              <article
                key={metricId}
                className={`min-w-0 rounded-lg border border-workspace-line bg-workspace-surface p-5 shadow-sm ${
                  [
                    "table",
                    "tables",
                    "comparison_table",
                    "line",
                    "grouped_bar",
                    "stacked_bar",
                  ].includes(metric.chart_type ?? "")
                    ? "md:col-span-2"
                    : ""
                }`}
              >
                <h3 className="text-base font-semibold text-workspace-ink">
                  {definition?.question || metricTitle}
                </h3>
                {definition?.available === false ? (
                  <p className="mt-4 rounded-md border border-dashed border-workspace-warning-line p-4 text-sm text-workspace-warning">
                    {definition.unavailable_reason || "Required source data is unavailable."}
                  </p>
                ) : (
                  <MetricCardContent metric={metric} title={metricTitle} />
                )}
                {definition && (
                  <details className="analytics-definition">
                    <summary>About this metric</summary>
                    <p>{definition.description}</p>
                    <p>Sources · {definition.sources?.join(", ").replaceAll("_", " ")}</p>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-workspace-line p-7 text-sm text-workspace-muted">
          This module has no metrics in the current snapshot.
        </div>
      )}
    </section>
  );
}
