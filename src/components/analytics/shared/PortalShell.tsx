import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Building2,
  LogOut,
  Search,
  LayoutDashboard,
  Store,
  Files,
  Activity,
  Cpu,
  Gauge,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { dashboardViews } from "@/features/analytics/lib/navigation";
import { Brand } from "@/components/marketing/Brand";
import "@/components/workspace/workspace.css";
import { endAnalyticsSession } from "@/features/analytics/auth/session";
import { formatCompanyName } from "@/features/analytics/lib/format";

const icons: Record<string, typeof Activity> = {
  overview: LayoutDashboard,
  activity: BarChart3,
  marketplace: Store,
  catalog: Files,
  performance: Gauge,
  usage: Cpu,
};
type PortalShellProps = {
  audience: "company" | "internal";
  company?: string;
  username: string;
  current: "dashboard" | "queries" | "companies";
  children: ReactNode;
  view?: string;
  onViewChange?: (view: string) => void;
};

export function PortalShell({
  audience,
  company,
  username,
  current,
  children,
  view = "overview",
  onViewChange,
}: PortalShellProps) {
  const queryClient = useQueryClient();
  const internal = audience === "internal";
  const dashboardHref = internal
    ? company
      ? `/internal/analytics/${company}`
      : "/internal/analytics"
    : `/analytics/${company}`;
  const queriesHref = internal
    ? `/internal/analytics/${company}/queries`
    : `/analytics/${company}/queries`;
  const logoutDestination = internal ? "/internal/analytics/login" : `/analytics/${company}/login`;
  return (
    <div className="qx-workspace qx-analytics-theme qx-analytics">
      <a className="qx-workspace-skip" href="#analytics-content">
        Skip to analytics
      </a>
      <header className="qx-workspace-header">
        <div className="qx-workspace-header-inner">
          <a href="/" aria-label="Querix AI home">
            <Brand />
          </a>
          <div className="qx-workspace-identity">
            <p>
              {company ? formatCompanyName(company) : "Querix"}{" "}
              <span>{internal ? "Internal analytics" : "Analytics"}</span>
            </p>
          </div>
          <div className="analytics-account">
            <UserRound size={16} />
            <span>{username}</span>
          </div>
          <button
            className="analytics-logout"
            aria-label="Log out"
            title="Log out"
            onClick={() => void endAnalyticsSession(queryClient, audience, logoutDestination)}
          >
            <LogOut size={16} />
            <span>Log out</span>
          </button>
        </div>
      </header>
      <div className="analytics-layout">
        <aside className="analytics-sidebar">
          <p className="analytics-sidebar-label">
            {internal ? "OPERATIONS" : "SEARCH INTELLIGENCE"}
          </p>
          <nav className="qx-workspace-nav" aria-label="Analytics portal">
            {internal && (
              <a
                href="/internal/analytics"
                aria-current={current === "companies" ? "page" : undefined}
              >
                <Building2 size={15} aria-hidden="true" />
                <span>Companies</span>
              </a>
            )}
            {company && (
              <>
                {Object.entries(dashboardViews(audience)).map(([id, label]) => {
                  const Icon = icons[id];
                  const active = current === "dashboard" && view === id;
                  return (
                    <a
                      key={id}
                      href={id === "overview" ? dashboardHref : dashboardHref + "?view=" + id}
                      aria-current={active ? "page" : undefined}
                      onClick={(event) => {
                        if (
                          !onViewChange ||
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey ||
                          event.button !== 0
                        )
                          return;
                        event.preventDefault();
                        onViewChange(id);
                        window.scrollTo(0, 0);
                      }}
                    >
                      <Icon size={17} />
                      {label}
                    </a>
                  );
                })}
                <a href={queriesHref} aria-current={current === "queries" ? "page" : undefined}>
                  <Search size={15} aria-hidden="true" />
                  <span>{internal ? "Requests" : "Search history"}</span>
                </a>
              </>
            )}
          </nav>
        </aside>
        <div id="analytics-content" tabIndex={-1}>
          {children}
        </div>
      </div>
    </div>
  );
}
