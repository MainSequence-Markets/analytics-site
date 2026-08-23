import type { ReactNode } from "react";

import { UniverseWorkspaceShell } from "@/features/portfolio-analytics/universe";

export function BondComparisonLayout({ children }: { children: ReactNode }) {
  return (
    <UniverseWorkspaceShell
      policy={{
        workspaceId: "bond-comparison",
        label: "Bond Comparison",
        modes: ["market", "custom"],
        defaultMode: "market",
        universeRequired: false,
        showActiveUniverseControl: false,
        scopeLabel: "Comparison source",
        customModeLabel: "From portfolios",
        customApplyLabel: "Use selected portfolios",
        emptyCustomLabel: "No portfolios selected",
      }}
    >
      {children}
    </UniverseWorkspaceShell>
  );
}
