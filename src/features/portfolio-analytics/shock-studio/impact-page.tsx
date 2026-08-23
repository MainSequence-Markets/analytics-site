import { Link } from "react-router-dom";

import { EChart, categoricalBarOption } from "@/components/charts/echart";
import { FrameGrid } from "@/components/data-grid/frame-grid";
import { EmptyState, KpiGrid, PageHeader, Panel } from "@/components/ui/surfaces";
import { useAnalysisWorkspaces } from "@/features/portfolio-analytics/workflows/workflow-provider";
import { frameRows } from "@/lib/frames/utils";

export function ShockImpactPage() {
  const { scenarioResult: result } = useAnalysisWorkspaces();
  return (
    <>
      <PageHeader eyebrow="Portfolio analytics" title="Scenario impact" description="Portfolio, line, and carry impact from the most recent Shock Studio calculation in this embedded session." actions={<Link className="button secondary" to="/portfolio-analytics/shock-studio">Open Shock Studio</Link>} />
      {!result && <EmptyState>Calculate a curve scenario first. The latest curve workflow is restored from this browser&apos;s local storage.</EmptyState>}
      {result && (
        <>
          <KpiGrid values={{ base_price: result.total_base_price, scenario_price: result.total_scenario_price, npv_impact: result.total_base_price != null && result.total_scenario_price != null ? result.total_scenario_price - result.total_base_price : null }} />
          <div className="grid-2">
            <Panel title="Portfolio NPV impact"><EChart option={categoricalBarOption(frameRows(result.frames.portfolio_impacts), "portfolio_name", "npv_impact")} /></Panel>
            <Panel title="Line NPV impact"><EChart option={categoricalBarOption(frameRows(result.frames.line_impacts), "asset_identifier", "npv_impact")} /></Panel>
          </div>
          <Panel title="Portfolio impacts"><FrameGrid frame={result.frames.portfolio_impacts} filename="portfolio-impacts.csv" /></Panel>
          <Panel title="Line impacts"><FrameGrid frame={result.frames.line_impacts} filename="line-impacts.csv" /></Panel>
          <Panel title="Carry impacts"><FrameGrid frame={result.frames.carry_impacts} filename="carry-impacts.csv" /></Panel>
        </>
      )}
    </>
  );
}
