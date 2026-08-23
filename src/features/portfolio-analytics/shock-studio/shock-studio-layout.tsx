import type { ReactNode } from "react";

import { AnalysisWorkflowProvider } from "@/features/portfolio-analytics/workflows/workflow-provider";

export function ShockStudioLayout({ children }: { children: ReactNode }) {
  return (
    <AnalysisWorkflowProvider workspace="shock-studio">
      {children}
    </AnalysisWorkflowProvider>
  );
}
