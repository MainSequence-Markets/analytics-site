import type { EChartsCoreOption } from "echarts/core";
import { FilterX, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { EChart } from "@/components/charts/echart";
import { FrameGrid } from "@/components/data-grid/frame-grid";
import { QuickSpread, type QuickMetric } from "@/components/quick-analytics";
import { CollapsiblePanel } from "@/components/ui/collapsible-panel";
import { EmptyState, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import { fixedIncomePricingPost } from "./providers/current-market-data-adapter";
import { useAsyncResource } from "@/lib/async-resource";
import { useCommandCenterTheme } from "@/themes/use-command-center-theme";

import {
  TiieMBondRelativeValueResponseSchema,
  filterTiieMBondRelativeValueRows,
  tiieCurveNodes,
  tiieMBondQuickStatistics,
  tiieMBondRelativeValueRows,
  tiieMBondRelativeValueSummary,
  type TiieCurveNode,
  type TiieMBondRelativeValueFilter,
  type TiieMBondRelativeValueResponse,
  type TiieMBondRelativeValueRow,
} from "./tiie-m-bond-relative-value-model";
import { TiieMBondRelativeValueTable } from "./tiie-m-bond-relative-value-table";

const YIELD_METRIC: QuickMetric = {
  id: "yield",
  label: "TIIE and M-Bond yields",
  unit: "percent",
  decimals: 4,
  favorableDirection: "neutral",
};
const SPREAD_METRIC: QuickMetric = {
  id: "spread",
  label: "M-Bond minus TIIE",
  unit: "basis-points",
  decimals: 2,
  favorableDirection: "higher",
};
const CLASSIFICATION_OPTIONS: Array<{ value: TiieMBondRelativeValueFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "cheap", label: "Cheap" },
  { value: "rich", label: "Rich" },
  { value: "on_curve", label: "On TIIE" },
  { value: "unranked", label: "Outside range" },
];

export function TiieMBondRelativeValuePage() {
  const [dateDraft, setDateDraft] = useState("");
  const [valuationDate, setValuationDate] = useState("");
  const [search, setSearch] = useState("");
  const [classification, setClassification] = useState<TiieMBondRelativeValueFilter>("all");
  const [minimumAbsoluteBp, setMinimumAbsoluteBp] = useState(0);
  const [minimumYears, setMinimumYears] = useState(0);
  const [maximumYears, setMaximumYears] = useState<number | null>(null);
  const { tokens } = useCommandCenterTheme();
  const query = useAsyncResource({
    key: ["fixed-income-analytics", "tiie-vs-m-bond-relative-value", valuationDate || "latest"],
    loader: (signal) => loadTiieMBondRelativeValue(valuationDate, signal),
    staleTime: 60_000,
  });
  const curveNodes = useMemo(
    () => query.data ? tiieCurveNodes(query.data.curve_nodes) : [],
    [query.data],
  );
  const bondRows = useMemo(
    () => query.data ? tiieMBondRelativeValueRows(query.data.relative_value) : [],
    [query.data],
  );
  const filteredRows = useMemo(
    () => filterTiieMBondRelativeValueRows(bondRows, {
      search,
      classification,
      minimumAbsoluteBp,
      minimumYears,
      maximumYears,
    }),
    [bondRows, classification, maximumYears, minimumAbsoluteBp, minimumYears, search],
  );
  const summary = useMemo(
    () => query.data ? tiieMBondRelativeValueSummary(query.data.summary) : null,
    [query.data],
  );
  const curveChart = useMemo(
    () => curveAndBondOption(curveNodes, filteredRows, tokens),
    [curveNodes, filteredRows, tokens],
  );
  const rankingChart = useMemo(
    () => spreadRankingOption(filteredRows, tokens),
    [filteredRows, tokens],
  );

  function applyValuationDate() {
    if (dateDraft === valuationDate) void query.refetch();
    else setValuationDate(dateDraft);
  }

  function resetFilters() {
    setSearch("");
    setClassification("all");
    setMinimumAbsoluteBp(0);
    setMinimumYears(0);
    setMaximumYears(null);
  }

  return (
    <div className="tiie-m-bond-rv-page">
      <PageHeader
        eyebrow="Fixed Income Analytics / Relative Value"
        title="TIIE vs M-Bond Relative Value"
        description="Compare current M-Bond yields with maturity-matched TIIE swap rates. Positive spreads identify bonds trading cheap to TIIE; negative spreads identify rich bonds."
        actions={
          <button
            className={`button secondary${query.isFetching ? " is-loading" : ""}`}
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw size={14} /> {query.isFetching ? "Refreshing" : "Refresh"}
          </button>
        }
      />

      <Panel
        title="Valuation and display controls"
        note="Valmer type-M bonds and the persisted TIIE swap curve are resolved at the selected valuation date."
      >
        <div className="tiie-m-bond-rv-controls">
          <label>
            <span>Valuation date</span>
            <input
              type="date"
              value={dateDraft}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => setDateDraft(event.target.value)}
            />
          </label>
          <button className="button secondary" onClick={applyValuationDate} disabled={query.isFetching}>
            {dateDraft ? "Load date" : "Use latest"}
          </button>
          <label className="tiie-m-bond-rv-search">
            <span>Search M-Bond</span>
            <div>
              <Search size={13} />
              <input
                type="search"
                placeholder="Identifier, series, or name"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </label>
          <label>
            <span>Minimum years</span>
            <input
              type="number"
              min="0"
              step="0.25"
              value={minimumYears}
              onChange={(event) => setMinimumYears(Math.max(0, Number(event.target.value) || 0))}
            />
          </label>
          <label>
            <span>Maximum years</span>
            <input
              type="number"
              min="0"
              step="0.25"
              placeholder="All"
              value={maximumYears ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                setMaximumYears(value ? Math.max(0, Number(value) || 0) : null);
              }}
            />
          </label>
          <label>
            <span>Minimum |spread| bp</span>
            <input
              type="number"
              min="0"
              step="1"
              value={minimumAbsoluteBp}
              onChange={(event) => setMinimumAbsoluteBp(Math.max(0, Number(event.target.value) || 0))}
            />
          </label>
          <button className="button ghost" onClick={resetFilters}>
            <FilterX size={14} /> Reset display
          </button>
          <div className="tabs tiie-m-bond-rv-classification" role="group" aria-label="Relative-value classification">
            {CLASSIFICATION_OPTIONS.map((option) => (
              <button
                className="tab"
                data-active={classification === option.value}
                aria-pressed={classification === option.value}
                onClick={() => setClassification(option.value)}
                key={option.value}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      <QueryMessage
        loading={query.isLoading}
        error={query.error}
        message="Loading the current M-Bond snapshot and TIIE swap curve..."
      />

      {query.data && summary && (
        <div className="tiie-m-bond-rv-results">
          <Panel>
            <QuickSpread
              subject={{
                id: "m-bond-universe",
                label: "Current M-Bond universe",
                description: `Valmer ${displayDate(query.data.valuation_date)} · TIIE curve ${displayDate(query.data.curve_effective_date)}`,
              }}
              comparisons={[{
                id: query.data.curve_identifier,
                label: "TIIE swap curve",
                description: `Effective ${displayDate(query.data.curve_effective_date)}`,
              }]}
              metrics={[YIELD_METRIC]}
              metricId="yield"
              spreadMetric={SPREAD_METRIC}
              statistics={tiieMBondQuickStatistics(summary)}
              formulaLabel="Spread (bp) = (M-Bond yield - linearly interpolated TIIE swap rate) x 100. No extrapolation outside the observed TIIE maturity range."
              coverage={{
                observationCount: summary.ranked,
                coveragePercent: summary.available ? (summary.ranked / summary.available) * 100 : 0,
                missingObservations: summary.outsideCurve,
                sourceLabel: `Valmer M + ${query.data.curve_identifier}.key_nodes`,
              }}
              showWindowSelector={false}
              underlyingLabel="TIIE swap curve and current M-Bond yields"
              spreadLabel="M-Bond minus TIIE ranking - positive cheap / negative rich"
              underlyingVisualization={
                curveNodes.length && filteredRows.length ? (
                  <EChart option={curveChart} height={380} ariaLabel="M-Bond yields against the TIIE swap curve" />
                ) : (
                  <EmptyState>No M-Bonds match the current display filters.</EmptyState>
                )
              }
              spreadVisualization={
                filteredRows.some((row) => row.spreadBp != null) ? (
                  <EChart
                    option={rankingChart}
                    height={Math.max(280, Math.min(540, filteredRows.length * 25 + 100))}
                    ariaLabel="M-Bond minus TIIE relative-value ranking"
                  />
                ) : (
                  <EmptyState>No ranked M-Bonds match the current display filters.</EmptyState>
                )
              }
            />
          </Panel>

          <div className="tiie-m-bond-rv-detail-stack">
            <CollapsiblePanel
              title="M-Bond relative-value table"
              note="Grouped market levels and spread signals, with expandable interpolation, price, and risk details."
              badge={`${filteredRows.length} / ${bondRows.length} M-Bonds`}
              defaultOpen
            >
              <TiieMBondRelativeValueTable rows={filteredRows} />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="TIIE swap curve nodes"
              note="Persisted construction nodes used for bounded maturity interpolation."
              badge={`${curveNodes.length} nodes`}
            >
              <FrameGrid
                frame={query.data.curve_nodes}
                filename="tiie-swap-curve-nodes.csv"
                height={380}
                columnHelp={curveColumnHelp}
              />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="Source and calculation status"
              note="Source dates, query bounds, interpolation method, shared spread engine, and readiness."
              badge={`${query.data.source_status.rows.length} checks`}
            >
              <FrameGrid
                frame={query.data.source_status}
                filename="tiie-vs-m-bond-source-status.csv"
                height={270}
              />
            </CollapsiblePanel>
          </div>
        </div>
      )}
    </div>
  );
}

function curveAndBondOption(
  curveNodes: TiieCurveNode[],
  rows: TiieMBondRelativeValueRow[],
  tokens: Record<string, string>,
): EChartsCoreOption {
  const classes: Array<{ value: TiieMBondRelativeValueFilter; label: string; color: string }> = [
    { value: "cheap", label: "Cheap M-Bond", color: tokens.success },
    { value: "rich", label: "Rich M-Bond", color: tokens.negative },
    { value: "on_curve", label: "On TIIE", color: tokens.primary },
    { value: "unranked", label: "Outside range", color: tokens["muted-foreground"] },
  ];
  return {
    animation: false,
    tooltip: { trigger: "item", formatter: curveTooltip },
    legend: { type: "scroll", top: 0, left: 8, right: 8 },
    grid: { left: 70, right: 28, top: 54, bottom: 62, containLabel: true },
    xAxis: {
      type: "value",
      min: 0,
      name: "Years to maturity",
      nameLocation: "middle",
      nameGap: 42,
      axisLabel: {
        hideOverlap: true,
        formatter: (value: number) => `${formatNumber(value, value < 2 ? 1 : 0)}Y`,
      },
    },
    yAxis: {
      type: "value",
      scale: true,
      name: "Rate / yield (%)",
      axisLabel: { formatter: (value: number) => `${formatNumber(value, 2)}%` },
    },
    dataZoom: [{ type: "inside", filterMode: "none" }],
    series: [
      {
        name: "TIIE swap curve",
        type: "line",
        data: curveNodes.map((node) => ({
          name: node.label,
          value: [node.remainingYears, node.ratePercent],
          maturityDate: node.maturityDate,
        })),
        showSymbol: true,
        symbol: "circle",
        symbolSize: 6,
        lineStyle: { width: 2 },
        emphasis: { focus: "series" },
      },
      ...classes.map((classification) => ({
        name: classification.label,
        type: "scatter" as const,
        symbol: "diamond",
        symbolSize: 10,
        itemStyle: { color: classification.color, borderColor: tokens.background, borderWidth: 1 },
        data: rows
          .filter((row) => row.relativeValue === classification.value)
          .map((row) => ({
            name: row.assetIdentifier,
            value: [row.remainingYears, row.bondYieldPercent],
            spreadBp: row.spreadBp,
            maturityDate: row.maturityDate,
          })),
      })),
    ],
  };
}

function spreadRankingOption(
  rows: TiieMBondRelativeValueRow[],
  tokens: Record<string, string>,
): EChartsCoreOption {
  const ranked = rows
    .filter((row) => row.spreadBp != null)
    .sort((left, right) => (left.spreadBp ?? 0) - (right.spreadBp ?? 0));
  return {
    animation: false,
    tooltip: { trigger: "item", formatter: spreadTooltip },
    grid: { left: 118, right: 38, top: 18, bottom: 48, containLabel: true },
    xAxis: {
      type: "value",
      name: "M-Bond yield - TIIE swap rate (bp)",
      nameLocation: "middle",
      nameGap: 34,
      axisLabel: { formatter: (value: number) => `${value > 0 ? "+" : ""}${formatNumber(value, 0)}` },
      splitLine: { show: true },
    },
    yAxis: {
      type: "category",
      data: ranked.map((row) => row.assetIdentifier),
      axisLabel: { width: 102, overflow: "truncate" },
    },
    series: [{
      name: "M-Bond minus TIIE",
      type: "bar",
      barMaxWidth: 16,
      data: ranked.map((row) => ({
        name: row.assetIdentifier,
        value: row.spreadBp,
        maturityDate: row.maturityDate,
        itemStyle: {
          color: row.relativeValue === "cheap"
            ? tokens.success
            : row.relativeValue === "rich"
              ? tokens.negative
              : tokens.primary,
          borderRadius: row.spreadBp != null && row.spreadBp >= 0
            ? [0, 3, 3, 0]
            : [3, 0, 0, 3],
        },
      })),
    }],
  };
}

function curveTooltip(params: unknown): string {
  const item = params as {
    seriesName?: string;
    name?: string;
    value?: unknown[];
    data?: { spreadBp?: number | null; maturityDate?: string };
  };
  const years = Number(item.value?.[0]);
  const value = Number(item.value?.[1]);
  const spread = item.data?.spreadBp;
  return [
    `<strong>${item.name || item.seriesName || "Observation"}</strong>`,
    `${formatNumber(years, 3)}Y · ${formatNumber(value, 4)}%`,
    item.data?.maturityDate || "",
    spread == null ? "" : `${spread > 0 ? "+" : ""}${formatNumber(spread, 2)} bp vs TIIE`,
  ].filter(Boolean).join("<br/>");
}

function spreadTooltip(params: unknown): string {
  const item = params as { name?: string; value?: number; data?: { maturityDate?: string } };
  const value = Number(item.value);
  return [
    `<strong>${item.name || "M-Bond"}</strong>`,
    `${value > 0 ? "+" : ""}${formatNumber(value, 2)} bp`,
    item.data?.maturityDate || "",
    value > 0 ? "Cheap to TIIE" : value < 0 ? "Rich to TIIE" : "On TIIE",
  ].filter(Boolean).join("<br/>");
}

async function loadTiieMBondRelativeValue(
  valuationDate: string,
  signal: AbortSignal,
): Promise<TiieMBondRelativeValueResponse> {
  const payload = await fixedIncomePricingPost<unknown>(
    "/workspace/fixed-income-analytics/tiie-vs-m-bond-relative-value",
    {
      valuation_date: valuationDate || null,
      market_data_set: "default",
    },
    signal,
  );
  return TiieMBondRelativeValueResponseSchema.parse(payload);
}

function displayDate(value: string): string {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
}

function formatNumber(value: number, digits: number): string {
  return Number.isFinite(value)
    ? new Intl.NumberFormat(undefined, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value)
    : "-";
}

const curveColumnHelp = {
  tiie_rate_percent: "Normalized TIIE construction-node rate used for maturity matching.",
  asset_identifier: "Persisted construction instrument for this TIIE curve node.",
  quote: "Persisted source quote retained for provenance.",
  quote_side: "Quote side selected by the persisted curve construction.",
};
