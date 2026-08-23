import type { ReactNode } from "react";

import { UniverseWorkspaceShell } from "@/features/portfolio-analytics/universe";

export function DailyMoversLayout({ children }: { children: ReactNode }) {
  return (
    <UniverseWorkspaceShell
      policy={{
        workspaceId: "daily-movers",
        label: "Daily Movers",
        modes: ["market", "active"],
        defaultMode: "market",
        universeRequired: false,
      }}
    >
      {children}
    </UniverseWorkspaceShell>
  );
}
