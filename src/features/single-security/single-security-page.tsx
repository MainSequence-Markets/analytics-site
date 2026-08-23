import { AlertTriangle, Calculator, LoaderCircle, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { EChart, categoricalBarOption } from "@/components/charts/echart";
import { FrameGrid } from "@/components/data-grid/frame-grid";
import { EmptyState, KpiGrid, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import { usePricingMarketDataSets } from "@/lib/api/pricing-reference-data";
import { pricingApiPost } from "@/lib/runtime/markets-runtime";
import { useAnalysisWorkflow } from "@/features/portfolio-analytics/workflows/workflow-provider";
import type { SingleSecurityResponse } from "@/lib/api/types";
import { useAsyncMutation } from "@/lib/async-resource";
import { frameRows } from "@/lib/frames/utils";

export function SingleSecurityPage() {
  const [searchParams] = useSearchParams();
  const assetIdentifierFromUrl = (searchParams.get("asset_identifier") ?? "").trim();
  return (
    <SingleSecurityWorkbench
      key={assetIdentifierFromUrl}
      initialAssetIdentifier={assetIdentifierFromUrl}
    />
  );
}

function SingleSecurityWorkbench({ initialAssetIdentifier }: { initialAssetIdentifier: string }) {
  const [assetIdentifier, setAssetIdentifier] = useState(initialAssetIdentifier);
  const [notional, setNotional] = useState(1_000_000);
  const [valuationDate, setValuationDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [marketDataSet, setMarketDataSet] = useState("default");
  const [parallelBp, setParallelBp] = useState(50);
  const [activeTab, setActiveTab] = useState("");
  const [requestedRun, setRequestedRun] = useState<"base" | "scenario">("base");
  const autoValuationAsset = useRef<string | null>(null);
  const curveWorkflow = useAnalysisWorkflow("shock-studio");
  const cachedMarketSets = curveWorkflow.frames.market_data_sets;
  const marketSets = usePricingMarketDataSets(
    Boolean(assetIdentifier.trim()) && !cachedMarketSets,
  );
  const marketSetsFrame = cachedMarketSets ?? marketSets.data;
  const analysis = useAsyncMutation<SingleSecurityResponse, boolean>({
    activityKey: ["single-security-valuation"],
    mutationFn: (withScenario: boolean, signal) =>
      pricingApiPost<SingleSecurityResponse>(
        withScenario ? "/workspace/single-security/curve-scenario/run" : "/workspace/single-security/valuation/run",
        {
          asset_identifier: assetIdentifier.trim(),
          target_notional: notional,
          valuation_date: valuationDate,
          market_data_set: marketDataSet,
          ...(withScenario ? { parallel_bp: parallelBp } : {}),
        },
        signal,
      ),
  });
  const mutateAnalysis = analysis.mutate;
  const runAnalysis = useCallback(
    (withScenario: boolean) => {
      setRequestedRun(withScenario ? "scenario" : "base");
      mutateAnalysis(withScenario);
    },
    [mutateAnalysis],
  );
  useEffect(() => {
    if (
      !initialAssetIdentifier ||
      autoValuationAsset.current === initialAssetIdentifier
    ) {
      return;
    }
    autoValuationAsset.current = initialAssetIdentifier;
    runAnalysis(false);
  }, [initialAssetIdentifier, runAnalysis]);
  const result = analysis.data;
  const errorRows = frameRows(result?.frames.pricing_errors);
  const tabs = result
    ? [
        ...(result.status === "error" && errorRows.length ? ["pricing_errors"] : []),
        ...Object.keys(result.frames).filter(
          (frame) => frame !== "pricing_errors" || result.status !== "error",
        ),
        "asset_detail",
        "pricing_detail",
      ]
    : [];
  const selectedTab = tabs.includes(activeTab) ? activeTab : tabs[0];
  return (
    <>
      <PageHeader eyebrow="Fixed-income workbench" title="Single-security analysis" description="Resolve one Valmer asset into market fields, pricing details, base valuation, analytics, cashflows, and an optional parallel scenario." />
      <Panel
        title="Security and valuation controls"
        note="Discount, projection, and benchmark curves are resolved automatically by valuation role from the selected market data set."
      >
        <div className="form-grid">
          <label className="field">Asset identifier<input className="input" value={assetIdentifier} onChange={(event) => setAssetIdentifier(event.target.value)} placeholder="Valmer asset_identifier" /></label>
          <label className="field">Target notional<input className="input" type="number" min={1} value={notional} onChange={(event) => setNotional(Number(event.target.value))} /></label>
          <label className="field">Valuation date<input className="input" type="date" value={valuationDate} onChange={(event) => setValuationDate(event.target.value)} /></label>
          <label className="field">Market data set<select className="select" value={marketDataSet} onChange={(event) => setMarketDataSet(event.target.value)}>{marketSetsFrame?.rows.map((row) => <option key={String(row.set_key)} value={String(row.set_key)}>{String(row.display_name ?? row.set_key)}</option>)}{!marketSetsFrame?.rows.length && <option value="default">default</option>}</select></label>
          <label className="field">Parallel bump bp<input className="input" type="number" value={parallelBp} onChange={(event) => setParallelBp(Number(event.target.value))} /></label>
        </div>
        <div className="inline-actions" style={{ marginTop: 12 }}>
          <button
            className={`button secondary ${analysis.isPending && requestedRun === "base" ? "is-loading" : ""}`}
            disabled={!assetIdentifier.trim() || analysis.isPending}
            onClick={() => runAnalysis(false)}
            aria-busy={analysis.isPending && requestedRun === "base" || undefined}
          >
            {analysis.isPending && requestedRun === "base" ? <LoaderCircle size={14} /> : <RefreshCw size={14} />}
            Base valuation
          </button>
          <button
            className={`button ${analysis.isPending && requestedRun === "scenario" ? "is-loading" : ""}`}
            disabled={!assetIdentifier.trim() || analysis.isPending}
            onClick={() => runAnalysis(true)}
            aria-busy={analysis.isPending && requestedRun === "scenario" || undefined}
          >
            {analysis.isPending && requestedRun === "scenario" ? <LoaderCircle size={14} /> : <Calculator size={14} />}
            Value + scenario
          </button>
        </div>
        {analysis.isPending && (
          <div
            className="curve-inline-status single-security-calculation-status is-loading"
            role="status"
            aria-live="polite"
          >
            <LoaderCircle size={14} aria-hidden="true" />
            <span>
              {requestedRun === "scenario" ? "Calculating valuation and scenario" : "Calculating base valuation"}
              {assetIdentifier.trim() ? ` for ${assetIdentifier.trim()}` : ""}…
            </span>
          </div>
        )}
        <QueryMessage error={analysis.error} />
        {result?.status === "error" && errorRows.length > 0 && (
          <div className="inline-notice is-danger" role="alert" style={{ marginTop: 12 }}>
            <AlertTriangle size={15} />
            <div>
              <strong>Security cannot be valued with the current data</strong>
              <span>{singleSecurityErrorSummary(errorRows)}</span>
            </div>
          </div>
        )}
      </Panel>
      {!result && !analysis.isPending && <EmptyState>Enter an asset identifier and run a base valuation or scenario.</EmptyState>}
      {result && (
        <>
          <KpiGrid values={{ total_base_price: result.total_base_price, dirty_price_units_preview: result.dirty_price_units_preview, pricing_errors: result.frames.pricing_errors?.rows.length ?? 0 }} />
          {result.frames.portfolio_impacts?.rows.length > 0 && <Panel title="Scenario impact"><EChart option={categoricalBarOption(frameRows(result.frames.portfolio_impacts), "portfolio_name", "npv_impact")} /></Panel>}
          <Panel title="Analysis result">
            <div className="tabs">{tabs.map((tab) => <button className="tab" data-active={selectedTab === tab} key={tab} onClick={() => setActiveTab(tab)}>{tab.replaceAll("_", " ")}</button>)}</div>
            {selectedTab === "asset_detail" && <pre className="json-view">{JSON.stringify(result.asset_detail, null, 2)}</pre>}
            {selectedTab === "pricing_detail" && <pre className="json-view">{JSON.stringify(result.pricing_detail, null, 2)}</pre>}
            {selectedTab && result.frames[selectedTab] && <FrameGrid frame={result.frames[selectedTab]} filename={`single-security-${selectedTab}.csv`} />}
          </Panel>
        </>
      )}
    </>
  );
}

function singleSecurityErrorSummary(rows: Record<string, unknown>[]): string {
  const messages = [...new Set(rows
    .map((row) => {
      const stage = String(row.stage ?? "analysis").replaceAll("_", " ");
      const message = String(row.message ?? "Unknown pricing failure");
      return `${stage}: ${message}`;
    })
    .filter(Boolean))];
  if (!messages.length) return "The backend returned no valuation and no diagnostic detail.";
  const visible = messages.slice(0, 3).join(" · ");
  return messages.length > 3 ? `${visible} · ${messages.length - 3} more` : visible;
}
