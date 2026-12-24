import { formatMetricValue } from "@/features/analytics/lib/format";
const palette = ["#315fde", "#0b9489", "#8764da", "#d69126", "#cc5372", "#64839e"];
export function Distribution({
  items,
  caption,
  totalLabel,
}: {
  items: { label: string; value: number; color?: string; href?: string }[];
  caption: string;
  totalLabel?: string;
}) {
  const total = items.reduce((sum, row) => sum + row.value, 0);
  if (!total) return <p className="analytics-small-note">No activity in this selection.</p>;

  const segments = items.map(({ value, color }, i) => {
    const start = (items.slice(0, i).reduce((sum, row) => sum + row.value, 0) / total) * 100;
    const end = start + (value / total) * 100;
    const segment = (color ?? palette[i % palette.length]) + " " + start + "% " + end + "%";

    return segment;
  });
  return (
    <div className="analytics-distribution">
      <div
        className="analytics-ring"
        aria-hidden="true"
        style={{ background: "conic-gradient(" + segments.join(",") + ")" }}
      >
        <div>
          <strong>{totalLabel ?? formatMetricValue(total)}</strong>
          <span>{caption}</span>
        </div>
      </div>
      <ul>
        {items.map(({ label, value, href, color }, index) => (
          <li key={label}>
            <i style={{ background: color ?? palette[index % palette.length] }} />
            {href ? <a href={href}>{label}</a> : <span>{label}</span>}
            <strong>{formatMetricValue(value)}</strong>
            <span>{((value / total) * 100).toFixed(1) + "%"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
