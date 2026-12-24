import { Building2, MapPinned, Store, UserRoundCheck, UsersRound, Zap } from "lucide-react";

import { formatMetricValue } from "@/features/analytics/lib/format";
import type { CompanyBusinessOverview as CompanyBusinessOverviewValue } from "@/features/analytics/model/types";

export function CompanyBusinessOverview({ overview }: { overview: CompanyBusinessOverviewValue }) {
  const cards = [
    { label: "Active listings", value: overview.active_listings, icon: Store },
    { label: "Active users", value: overview.active_users, icon: UsersRound },
    { label: "Active sellers", value: overview.active_sellers, icon: UserRoundCheck },
    {
      label: "Cities with supply",
      value: overview.cities_with_active_supply,
      icon: MapPinned,
    },
    {
      label: "Recorded demand",
      value: overview.recorded_demand,
      icon: Building2,
    },
    {
      label: "Demand fulfillment",
      value: overview.fulfillment_rate,
      valueKey: "rate",
      icon: Zap,
    },
  ];

  return (
    <section className="mb-6" aria-labelledby="business-overview-heading">
      <h2 id="business-overview-heading" className="sr-only">
        Marketplace totals
      </h2>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ label, value, valueKey = "value", icon: Icon }) => (
          <article key={label} className="analytics-summary-card">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-workspace-muted">{label}</p>
              <Icon className="h-4 w-4 text-workspace-blue" aria-hidden="true" />
            </div>
            <strong>{formatMetricValue(value, valueKey)}</strong>
          </article>
        ))}
      </div>
      <details className="analytics-technical">
        <summary>How to read these totals</summary>
        <p>{overview.scope}</p>
        <p>
          Active listings exclude deleted ads and include listing statuses 1 and 8. Demand
          fulfillment measures searches returning results, not purchases.
        </p>
      </details>
    </section>
  );
}
