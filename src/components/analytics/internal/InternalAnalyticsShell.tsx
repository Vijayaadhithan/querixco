import type { ReactNode } from "react";

import { PortalShell } from "../shared/PortalShell";

export function InternalAnalyticsShell({
  company,
  username,
  current,
  children,
  view,
  onViewChange,
}: {
  company?: string;
  username: string;
  current: "companies" | "dashboard" | "queries";
  children: ReactNode;
  view?: string;
  onViewChange?: (view: string) => void;
}) {
  return (
    <PortalShell
      audience="internal"
      company={company}
      username={username}
      current={current}
      view={view}
      onViewChange={onViewChange}
    >
      {children}
    </PortalShell>
  );
}
