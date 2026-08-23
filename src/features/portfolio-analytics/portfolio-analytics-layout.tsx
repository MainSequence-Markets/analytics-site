import type { ReactNode } from "react";

import { AnalysisWorkflowProvider } from "@/features/portfolio-analytics/workflows/workflow-provider";

export function PortfolioAnalyticsLayout({ children }: { children: ReactNode }) {
  return (
    <AnalysisWorkflowProvider workspace="portfolio-analytics">
      {children}
    </AnalysisWorkflowProvider>
  );
}
