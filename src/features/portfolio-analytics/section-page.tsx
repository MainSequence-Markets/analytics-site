import { RefreshCw } from "lucide-react";
import { lazy, Suspense } from "react";

import { EmptyState, PageHeader, QueryMessage } from "@/components/ui/surfaces";
import {
  type PortfolioSnapshotOptions,
  defaultSnapshotOptions,
} from "@/features/portfolio-analytics/api";
import { PortfolioSectionControls } from "@/features/portfolio-analytics/section-controls";
import { FramePanel } from "@/features/portfolio-analytics/frame-panel";
import {
  useAnalysisWorkspaces,
  useAnalysisWorkflow,
} from "@/features/portfolio-analytics/workflows/workflow-provider";
import type { TabularFrame } from "@/lib/api/types";
import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";

export type PortfolioAnalyticsSection =
  | "overview"
  | "holdings"
  | "performance"
  | "relative"
  | "diagnostics";

const PerformanceSection = lazy(
  () => import("@/features/portfolio-analytics/sections/performance-section"),
);
const RelativeSection = lazy(
  () => import("@/features/portfolio-analytics/sections/relative-section"),
);

const copy: Record<PortfolioAnalyticsSection, [string, string]> = {
  overview: ["Portfolio overview", "Selected groups and portfolios in the active analytical universe."],
  holdings: ["Latest holdings", "Virtualized latest portfolio weights with pricing and coverage context."],
  performance: ["Portfolio performance", "Comparable portfolio-value histories rendered on a financial time axis."],
  relative: ["Relative intelligence", "Rolling leaders and portfolio co-movement across the selected history."],
  diagnostics: ["Diagnostics", "Source, selection, and pricing-detail errors for technical investigation."],
};

export function PortfolioAnalyticsSectionPage({ section }: { section: PortfolioAnalyticsSection }) {
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const hasSelection = Boolean(activeUniverse?.groups.length);
  const workflow = useAnalysisWorkflow(section);
  const { refreshWorkflow } = useAnalysisWorkspaces();
  const options = {
    ...defaultSnapshotOptions(section),
    ...workflow.inputs,
  } as PortfolioSnapshotOptions;
  const frames = workflow.frames;
  const loading = workflow.status === "queued" || workflow.status === "loading";
  const [title, description] = copy[section];
  return (
    <>
      <PageHeader
        eyebrow="Portfolio analytics"
        title={title}
        description={description}
        actions={
          <button
            className="button secondary"
            onClick={() => void refreshWorkflow(section, options)}
            disabled={!hasSelection || loading}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        }
      />
      <PortfolioSectionControls
        key={`${section}:${JSON.stringify(workflow.inputs)}`}
        section={section}
        value={options}
        onApply={(nextOptions) => void refreshWorkflow(section, nextOptions)}
      />
      {!hasSelection && <EmptyState>Select an active portfolio universe from the application header.</EmptyState>}
      <QueryMessage
        loading={loading}
        error={workflow.error}
        message={`Preparing ${section} data for the selected group…`}
      />
      {workflow.status === "error" && (
        <FramePanel title="Request errors" frame={frames.snapshot_errors} />
      )}
      {Object.keys(frames).length > 0 && <SectionBody section={section} frames={frames} />}
    </>
  );
}

function SectionBody({ section, frames }: { section: PortfolioAnalyticsSection; frames: Record<string, TabularFrame> }) {
  if (section === "overview") {
    return (
      <div className="grid-2">
        <FramePanel title="Selected groups" frame={frames.selected_groups} />
        <FramePanel title="Selected portfolios" frame={frames.selected_portfolios} />
      </div>
    );
  }
  if (section === "holdings") {
    return (
      <FramePanel title="Latest weights" frame={frames.latest_weights} filename="latest-portfolio-weights.csv" />
    );
  }
  if (section === "performance") {
    return (
      <Suspense fallback={<div className="empty">Loading performance visualization...</div>}>
        <PerformanceSection frames={frames} />
      </Suspense>
    );
  }
  if (section === "relative") {
    return (
      <Suspense fallback={<div className="empty">Loading relative-analysis visualizations...</div>}>
        <RelativeSection frames={frames} />
      </Suspense>
    );
  }
  return <FramePanel title="Snapshot errors" frame={frames.snapshot_errors} filename="snapshot-errors.csv" />;
}
