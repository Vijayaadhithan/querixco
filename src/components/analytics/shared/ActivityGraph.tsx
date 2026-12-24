import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { formatMetricValue, humanizeKey } from "@/features/analytics/lib/format";
import type { DashboardMainGraph } from "@/features/analytics/model/types";
const graphColors = [
  "var(--color-workspace-blue)",
  "var(--analytics-series-cyan, #18c7d9)",
  "var(--analytics-series-soft, #a9c9ff)",
  "var(--analytics-series-warning, #f4cd86)",
];
export function ActivityGraph({
  graph,
  report = false,
  percent = false,
  compact = false,
  counts,
  intervalLink,
  linkLabel,
}: {
  graph: DashboardMainGraph;
  report?: boolean;
  percent?: boolean;
  compact?: boolean;
  counts?: DashboardMainGraph["series"];
  intervalLink?: (index: number) => string | undefined;
  linkLabel?: string;
}) {
  const series = graph.series.filter((item) => item.values.length > 0).slice(0, 4);
  const allValues = series.flatMap((item) => item.values).filter(Number.isFinite);
  const peak = allValues.reduce((a, b) => Math.max(a, b), 1);
  const step = Math.pow(10, Math.floor(Math.log10(peak / 4)));
  const max = percent
    ? Math.min(100, Math.ceil(peak / 4 / step) * 4 * step)
    : Math.ceil(peak / 4 / Math.max(1, step)) * 4 * Math.max(1, step);
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    if (!container.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(220, Math.round(entry.contentRect.width))),
    );
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [series.length, allValues.length]);
  const format = (value: number | undefined) =>
    value === undefined || !Number.isFinite(value)
      ? "—"
      : percent
        ? `${Number(value.toFixed(1))}%`
        : formatMetricValue(value);
  const [activeIndex, setActiveIndex] = useState<number>();
  const selected =
    activeIndex !== undefined && activeIndex < graph.labels.length
      ? activeIndex
      : graph.labels.length - 1;
  const axisLabel = (value: string) => (report ? value : shortLabel(value, graph.timezone));
  const href = selected >= 0 ? intervalLink?.(selected) : undefined;
  const height = compact ? 160 : 224;
  const padding = { top: 20, right: 20, bottom: 40, left: 46 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const labelIndexes = graph.labels.length
    ? Array.from(
        new Set(
          (width < 360 && graph.granularity === "hour"
            ? [0, 1]
            : width < 500
              ? [0, 0.5, 1]
              : [0, 0.25, 0.5, 0.75, 1]
          ).map((ratio) => Math.round((graph.labels.length - 1) * ratio)),
        ),
      )
    : [];

  function point(value: number, index: number, count: number): string {
    const x = padding.left + (count <= 1 ? plotWidth / 2 : (index / (count - 1)) * plotWidth);
    const y = padding.top + plotHeight - (Math.max(0, value) / max) * plotHeight;
    return `${x},${y}`;
  }

  return (
    <article className="relative analytics-chart rounded-lg border border-workspace-line bg-workspace-surface p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-semibold text-workspace-ink">{graph.title}</h3>
          {!report && (
            <p className="mt-1 text-xs text-workspace-muted">
              {humanizeKey(graph.granularity)} intervals · {graph.timezone}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {series.map((item, index) => (
            <span
              key={item.name}
              className="inline-flex items-center gap-1.5 text-xs text-workspace-muted"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: graphColors[index] }}
                aria-hidden="true"
              />
              {humanizeKey(item.name)}
            </span>
          ))}
        </div>
      </div>

      {graph.labels.length > 0 && allValues.length > 0 ? (
        <div ref={container} className="mt-5 min-w-0">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full"
            role="img"
            aria-label={`${graph.title} line chart`}
            onPointerMove={
              counts
                ? (event) => {
                    const bounds = event.currentTarget.getBoundingClientRect();
                    const x = ((event.clientX - bounds.left) * width) / bounds.width;
                    const index = Math.max(
                      0,
                      Math.min(
                        graph.labels.length - 1,
                        Math.round(((x - padding.left) / plotWidth) * (graph.labels.length - 1)),
                      ),
                    );
                    setActiveIndex(index);
                  }
                : undefined
            }
          >
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = padding.top + plotHeight * ratio;
              const value = percent ? max * (1 - ratio) : Math.round(max * (1 - ratio));
              return (
                <g key={ratio}>
                  <line
                    x1={padding.left}
                    x2={width - padding.right}
                    y1={y}
                    y2={y}
                    stroke="var(--color-workspace-line)"
                  />
                  <text
                    x={padding.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="var(--color-workspace-muted)"
                    fontSize="11"
                  >
                    {format(value)}
                  </text>
                </g>
              );
            })}
            {series.map((item, seriesIndex) => {
              const paths: string[][] = [];
              let segment: string[] = [];
              item.values.forEach((value, i) => {
                if (!Number.isFinite(value)) {
                  segment = [];
                  return;
                }
                if (!segment.length) paths.push(segment);
                segment.push(point(value, i, graph.labels.length));
              });
              return (
                <g key={item.name} stroke={graphColors[seriesIndex]}>
                  {paths.map((points, i) => {
                    if (points.length === 1) {
                      const [cx, cy] = points[0].split(",");
                      return (
                        <circle key={i} cx={cx} cy={cy} r={3} fill={graphColors[seriesIndex]} />
                      );
                    }
                    return (
                      <polyline
                        key={i}
                        points={points.join(" ")}
                        fill="none"
                        className="qx-chart-line"
                        pathLength={1}
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    );
                  })}
                </g>
              );
            })}
            {counts &&
              graph.labels.map((label, i) => {
                const step = plotWidth / Math.max(1, graph.labels.length - 1);
                const x =
                  graph.labels.length === 1
                    ? padding.left + plotWidth / 2
                    : padding.left + i * step;
                const target = intervalLink?.(i);
                const rect = (
                  <rect
                    x={Math.max(padding.left, x - step / 2)}
                    y={padding.top}
                    width={
                      graph.labels.length === 1
                        ? plotWidth
                        : i === 0 || i === graph.labels.length - 1
                          ? step / 2
                          : step
                    }
                    height={plotHeight}
                    fill="transparent"
                    onPointerDown={() => setActiveIndex(i)}
                  />
                );
                return (
                  <g key={i}>
                    {i === selected &&
                      series.map((s, j) => {
                        if (!Number.isFinite(s.values[i])) return null;
                        const [cx, cy] = point(s.values[i], i, graph.labels.length).split(",");
                        return (
                          <circle
                            key={s.name}
                            cx={cx}
                            cy={cy}
                            r="4.5"
                            stroke="white"
                            strokeWidth="2"
                            fill={graphColors[j]}
                          />
                        );
                      })}
                    {i === selected && (
                      <line
                        x1={x}
                        x2={x}
                        y1={padding.top}
                        y2={height - padding.bottom}
                        stroke="var(--color-workspace-muted)"
                        strokeDasharray="3 4"
                      />
                    )}
                    {target ? (
                      <a href={target} tabIndex={-1} aria-label={`${linkLabel} · ${label}`}>
                        {rect}
                      </a>
                    ) : (
                      rect
                    )}
                  </g>
                );
              })}
            {labelIndexes.map((index) => {
              const x =
                padding.left +
                (graph.labels.length <= 1
                  ? plotWidth / 2
                  : (index / (graph.labels.length - 1)) * plotWidth);
              return (
                <text
                  key={`${graph.labels[index]}-${index}`}
                  x={x}
                  y={height - 10}
                  textAnchor={
                    index === 0 ? "start" : index === graph.labels.length - 1 ? "end" : "middle"
                  }
                  fill="var(--color-workspace-muted)"
                  fontSize="11"
                >
                  {axisLabel(graph.labels[index])}
                </text>
              );
            })}
          </svg>
          {counts && selected >= 0 && (
            <div className="analytics-interval">
              <label>
                Interval{" "}
                <select
                  aria-label={`${graph.title} interval`}
                  value={selected}
                  onChange={(e) => setActiveIndex(Number(e.target.value))}
                >
                  {graph.labels.map((label, i) => (
                    <option key={i} value={i}>
                      {axisLabel(label)}
                    </option>
                  ))}
                </select>
              </label>
              <div aria-live="polite">
                {counts.map((s) => (
                  <span key={s.name}>
                    {s.name === "Zero result"
                      ? "No results"
                      : s.name === "Failed outcomes"
                        ? "Failures"
                        : s.name}{" "}
                    <strong>{s.values[selected]?.toLocaleString() ?? "—"}</strong>
                  </span>
                ))}
                {percent && (
                  <span>
                    Rate <strong>{format(series[0]?.values[selected])}</strong>
                  </span>
                )}
              </div>
              {href && (
                <a href={href}>
                  {linkLabel} <ArrowUpRight size={14} />
                </a>
              )}
            </div>
          )}
          <div className="sr-only">
            <table>
              <caption>{graph.title} values</caption>
              <thead>
                <tr>
                  <th scope="col">Interval</th>
                  {series.map((item) => (
                    <th key={item.name} scope="col">
                      {humanizeKey(item.name)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {graph.labels.map((label, index) => (
                  <tr key={`${label}-${index}`}>
                    <th scope="row">{label}</th>
                    {series.map((item) => (
                      <td key={item.name}>{format(item.values[index])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="mt-5 rounded-md border border-dashed border-workspace-line p-6 text-sm text-workspace-muted">
          {percent
            ? "No measured activity in this selection to calculate a rate."
            : "No activity matches the current filters."}
        </p>
      )}
    </article>
  );
}

function shortLabel(value: string, timezone: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value.slice(0, 12);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    timeZone: value.includes("T") ? timezone : "UTC",
    ...(value.includes("T") ? { hour: "numeric" } : {}),
  }).format(parsed);
}
