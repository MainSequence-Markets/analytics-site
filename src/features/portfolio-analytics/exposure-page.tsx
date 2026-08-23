import { RefreshCw } from "lucide-react";

import { EChart, groupedCategoricalBarOption } from "@/components/charts/echart";
import { EmptyState, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import {
  type PortfolioSnapshotOptions,
  defaultSnapshotOptions,
} from "@/features/portfolio-analytics/api";
import { FramePanel } from "@/features/portfolio-analytics/frame-panel";
import { PortfolioSectionControls } from "@/features/portfolio-analytics/section-controls";
import {
  useAnalysisWorkspaces,
  useAnalysisWorkflow,
} from "@/features/portfolio-analytics/workflows/workflow-provider";
import { frameRows } from "@/lib/frames/utils";
import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";

export function PortfolioExposurePage() {
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const hasSelection = Boolean(activeUniverse?.groups.length);
  const workflow = useAnalysisWorkflow("exposures");
  const { refreshWorkflow } = useAnalysisWorkspaces();
  const options = {
    ...defaultSnapshotOptions("exposures"),
    ...workflow.inputs,
  } as PortfolioSnapshotOptions;
  const frames = workflow.frames;
  const coreLoading = workflow.pendingStages.includes("core");
  const pricingLoading = workflow.pendingStages.includes("pricing");

  return (
    <>
      <PageHeader
        eyebrow="Portfolio analytics"
        title="Portfolio exposure comparison"
        description="Compare concentration and maturity structure portfolio by portfolio. Weight-based token exposure renders without waiting for the pricing runtime."
        actions={
          <div className="inline-actions">
            <button
              className="button secondary"
              onClick={() => void refreshWorkflow("exposures", options)}
              disabled={!hasSelection || coreLoading || pricingLoading}
            >
              <RefreshCw size={14} /> Refresh weights
            </button>
            <button
              className="button secondary"
              onClick={() => void refreshWorkflow("exposures", options)}
              disabled={!hasSelection || coreLoading || pricingLoading}
            >
              <RefreshCw size={14} /> Refresh maturities
            </button>
          </div>
        }
      />
      <PortfolioSectionControls
        key={`exposures:${JSON.stringify(workflow.inputs)}`}
        section="exposures"
        value={options}
        onApply={(nextOptions) => void refreshWorkflow("exposures", nextOptions)}
      />
      {!hasSelection && <EmptyState>Select an active portfolio universe from the application header.</EmptyState>}

      <QueryMessage
        loading={coreLoading}
        error={workflow.stageErrors.core ? new Error(workflow.stageErrors.core) : null}
        message="Loading portfolio weights and token classifications…"
      />
      {workflow.stageErrors.core && (
        <FramePanel title="Token exposure errors" frame={frames.snapshot_errors} />
      )}
      {frames.weights_by_token && (
        <>
          <Panel title="Token exposure by portfolio" note="Grouped bars; every series is one portfolio">
            <EChart
              option={groupedCategoricalBarOption(
                frameRows(frames.weights_by_token),
                "token",
                "portfolio_name",
                "weight",
              )}
              height={430}
            />
          </Panel>
          <FramePanel
            title="Portfolio token exposure detail"
            frame={frames.weights_by_token}
            filename="portfolio-token-exposure.csv"
          />
        </>
      )}

      <Panel
        title="Maturity exposure"
        note="This stage depends on pricing-market fields and resolves independently from token exposure."
      >
        <QueryMessage
          loading={pricingLoading}
          error={workflow.stageErrors.pricing ? new Error(workflow.stageErrors.pricing) : null}
          message="Waiting for pricing readiness and loading maturity fields…"
        />
        {frames.maturity_buckets && (
          <EChart
            option={groupedCategoricalBarOption(
              frameRows(frames.maturity_buckets),
              "bucket",
              "portfolio_name",
              "weight",
            )}
            height={430}
          />
        )}
      </Panel>
      {workflow.stageErrors.pricing && (
        <FramePanel title="Maturity exposure errors" frame={frames.snapshot_errors} />
      )}
      {frames.maturity_buckets && (
        <>
          <FramePanel
            title="Portfolio maturity exposure detail"
            frame={frames.maturity_buckets}
            filename="portfolio-maturity-exposure.csv"
          />
          <FramePanel
            title="Missing maturity diagnostics"
            frame={frames.missing_maturity_rows}
            filename="missing-maturity.csv"
          />
        </>
      )}
    </>
  );
}
