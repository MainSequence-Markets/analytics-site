import type { EChartsCoreOption } from "echarts/core";
import { FilterX, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { CurveKeyNodesChart } from "@/components/charts/curve-key-nodes-chart";
import { EChart } from "@/components/charts/echart";
import { FrameGrid } from "@/components/data-grid/frame-grid";
import { QuickSpread, type QuickMetric } from "@/components/quick-analytics";
import { CollapsiblePanel } from "@/components/ui/collapsible-panel";
import { EmptyState, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import { fixedIncomePricingPost } from "./providers/current-market-data-adapter";
import { useAsyncResource } from "@/lib/async-resource";
import type { TabularFrame } from "@/lib/api/types";
import { useCommandCenterTheme } from "@/themes/use-command-center-theme";

import {
  CeteRelativeValueResponseSchema,
  ceteQuickStatistics,
  ceteRelativeValueRows,
  ceteRelativeValueSummary,
  filterCeteRelativeValueRows,
  type CeteRelativeValueFilter,
  type CeteRelativeValueResponse,
  type CeteRelativeValueRow,
} from "./cete-relative-value-model";

const YIELD_METRIC: QuickMetric = {
  id: "yield",
  label: "F-TIIE fair yield and CETE market yield",
  unit: "percent",
  decimals: 4,
  favorableDirection: "neutral",
};
const RELATIVE_VALUE_METRIC: QuickMetric = {
  id: "relative-value",
  label: "CETE minus F-TIIE fair yield",
  unit: "basis-points",
  decimals: 2,
  favorableDirection: "higher",
};
const CLASSIFICATION_OPTIONS: Array<{ value: CeteRelativeValueFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "cheap", label: "Cheap" },
  { value: "rich", label: "Rich" },
  { value: "on_curve", label: "On curve" },
  { value: "unranked", label: "Unranked" },
];

export function CeteRelativeValuePage() {
  const [dateDraft, setDateDraft] = useState("");
  const [valuationDate, setValuationDate] = useState("");
  const [search, setSearch] = useState("");
  const [classification, setClassification] = useState<CeteRelativeValueFilter>("all");
  const [minimumAbsoluteBp, setMinimumAbsoluteBp] = useState(0);
  const [minimumYears, setMinimumYears] = useState(0);
  const [maximumYears, setMaximumYears] = useState<number | null>(null);
  const { tokens } = useCommandCenterTheme();
  const query = useAsyncResource({
    key: ["fixed-income-analytics", "cete-relative-value", valuationDate || "latest"],
    loader: (signal) => loadCeteRelativeValue(valuationDate, signal),
    staleTime: 60_000,
  });
  const ceteRows = useMemo(
    () => query.data ? ceteRelativeValueRows(query.data.cete_relative_value) : [],
    [query.data],
  );
  const filteredRows = useMemo(
    () => filterCeteRelativeValueRows(ceteRows, {
      search,
      classification,
      minimumAbsoluteBp,
      minimumYears,
      maximumYears,
    }),
    [ceteRows, classification, maximumYears, minimumAbsoluteBp, minimumYears, search],
  );
  const summary = useMemo(
    () => query.data ? ceteRelativeValueSummary(query.data.summary) : null,
    [query.data],
  );
  const filteredFrame = useMemo(
    () => query.data ? frameForRows(query.data.cete_relative_value, filteredRows) : null,
    [filteredRows, query.data],
  );
  const ceteUniverseFrame = useMemo(
    () => filteredFrame ? selectFrameColumns(filteredFrame, CETE_UNIVERSE_COLUMNS) : null,
    [filteredFrame],
  );
  const instrumentRows = useMemo(
    () => query.data ? filteredRows
      .filter((row) => row.status === "ranked")
      .map((row) => ({
        status: "ready",
        curve_identifier: query.data!.curve_identifier,
        asset_identifier: row.assetIdentifier,
        asset_name: row.name,
        instrument_type: "CETE",
        instrument_maturity_date: row.maturityDate,
        instrument_yield: row.sourceYieldPercent,
        instrument_yield_unit: "percent",
        instrument_yield_status: "available",
        yield_curve_spread_bp: row.relativeValueBp,
        role_key: "relative_value_benchmark",
        index_identifier: "F-TIIE",
      })) : [],
    [filteredRows, query.data],
  );
  const rankingChart = useMemo(
    () => relativeValueOption(filteredRows, tokens),
    [filteredRows, tokens],
  );

  function applyValuationDate() {
    if (!dateDraft) return;
    if (dateDraft === valuationDate) void query.refetch();
    else setValuationDate(dateDraft);
  }

  function useLatestAvailable() {
    setDateDraft("");
    if (!valuationDate) void query.refetch();
    else setValuationDate("");
  }

  function resetFilters() {
    setSearch("");
    setClassification("all");
    setMinimumAbsoluteBp(0);
    setMinimumYears(0);
    setMaximumYears(null);
  }

  return (
    <div className="cete-rv-page">
      <PageHeader
        eyebrow="Fixed Income Analytics"
        title="CETE Relative Value"
        description="Compare each observed CETE yield with the simple yield implied by the existing F-TIIE discount curve at the exact same maturity."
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
        note="Latest available is the default and resolves the newest Valmer snapshot that is not newer than the latest F-TIIE curve. A historical date is loaded only after you explicitly apply it."
      >
        <div className="cete-rv-controls">
          <div className="cete-rv-date-mode field">
            <span>Valuation source</span>
            <button
              className="tab"
              data-active={!valuationDate}
              aria-pressed={!valuationDate}
              onClick={useLatestAvailable}
              disabled={query.isFetching}
              type="button"
            >
              Latest available
            </button>
          </div>
          <label>
            <span>Specific historical date</span>
            <input
              type="date"
              value={dateDraft}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(event) => setDateDraft(event.target.value)}
            />
          </label>
          <button
            className="button secondary"
            onClick={applyValuationDate}
            disabled={query.isFetching || !dateDraft}
          >
            Load date
          </button>
          <label className="cete-rv-search">
            <span>Search CETE</span>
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
            <span>Minimum |RV| bp</span>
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
          <div className="cete-rv-as-of" role="status">
            <span>{valuationDate ? "Historical snapshot" : "Latest available snapshot"}</span>
            <strong>{query.data ? displayDate(query.data.valuation_date) : "Resolving…"}</strong>
          </div>
          <div className="tabs cete-rv-classification" role="group" aria-label="Relative-value classification">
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
        message="Loading the common CETE and F-TIIE snapshot…"
      />

      {query.data && summary && (
        <div className="cete-rv-results">
          <Panel
            title={`CETES · ${valuationDate ? "historical" : "latest available"}`}
            note={`${filteredRows.length} of ${ceteRows.length} quoted, unexpired CETES at ${displayDate(query.data.valuation_date)}. Click a CETE for security analysis, history, or change.`}
          >
            {ceteUniverseFrame?.rows.length ? (
              <FrameGrid
                frame={ceteUniverseFrame}
                filename="cete-universe.csv"
                height={Math.max(210, Math.min(430, 72 + filteredRows.length * 31))}
                columnHelp={ceteColumnHelp}
              />
            ) : (
              <EmptyState>No CETES match the current display filters.</EmptyState>
            )}
          </Panel>
          <Panel>
            <QuickSpread
              subject={{
                id: "cete-universe",
                label: "Current CETE universe",
                description: `${displayDate(query.data.valuation_date)} Valmer snapshot`,
              }}
              comparisons={[{
                id: query.data.curve_identifier,
                label: "F-TIIE discount-implied fair yield",
                description: `Effective ${displayDate(query.data.curve_effective_date)}`,
              }]}
              metrics={[YIELD_METRIC]}
              metricId="yield"
              spreadMetric={RELATIVE_VALUE_METRIC}
              statistics={ceteQuickStatistics(summary)}
              formulaLabel="Relative value (bp) = (observed CETE yield − F-TIIE fair yield) × 10,000. F-TIIE fair yield = (1 / discount factor − 1) × 360 / days. The existing canonical F-TIIE curve is evaluated at each exact CETE maturity; there is no extrapolation."
              coverage={{
                observationCount: summary.ranked,
                coveragePercent: summary.available ? (summary.ranked / summary.available) * 100 : 0,
                missingObservations: summary.outsideCurve,
                sourceLabel: `Valmer BI yields + ${query.data.curve_identifier}`,
              }}
              showWindowSelector={false}
              underlyingLabel="F-TIIE fair-yield line and observed CETE yields"
              spreadLabel="Relative-value ranking · positive cheap / negative rich"
              underlyingVisualization={
                query.data.curve_nodes.rows.length && filteredRows.length ? (
                  <CurveKeyNodesChart
                    baseFrame={query.data.curve_nodes}
                    instrumentRows={instrumentRows}
                  />
                ) : (
                  <EmptyState>No CETES match the current display filters.</EmptyState>
                )
              }
              spreadVisualization={
                filteredRows.some((row) => row.relativeValueBp != null) ? (
                  <EChart
                    option={rankingChart}
                    height={Math.max(280, Math.min(540, filteredRows.length * 25 + 100))}
                    ariaLabel="CETE relative-value ranking"
                  />
                ) : (
                  <EmptyState>No ranked CETES match the current display filters.</EmptyState>
                )
              }
            />
          </Panel>

          <div className="cete-rv-detail-stack">
            <CollapsiblePanel
              title="Full CETE calculation detail"
              note="Observed CETE yield, exact-maturity F-TIIE discount factor and fair yield, residual, source prices, liquidity, and status."
              badge={`${filteredRows.length} / ${ceteRows.length} CETES`}
            >
              <FrameGrid
                frame={filteredFrame}
                filename="cete-relative-value.csv"
                height={420}
                columnHelp={ceteColumnHelp}
              />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="F-TIIE fair-yield curve points"
              note="A runtime handle is created directly from the already-materialized F-TIIE zero nodes, then evaluated at relevant source nodes and every CETE maturity. These rows drive the shared multi-curve chart."
              badge={`${query.data.curve_nodes.rows.length} points`}
            >
              <FrameGrid
                frame={query.data.curve_nodes}
                filename="cete-rv-fttiie-fair-yield-curve.csv"
                height={380}
                columnHelp={curveColumnHelp}
              />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="Source and calculation status"
              note="Source dates, bounded query coverage, materialized curve-handle resolution, and readiness."
              badge={`${query.data.source_status.rows.length} checks`}
            >
              <FrameGrid
                frame={query.data.source_status}
                filename="cete-rv-source-status.csv"
                height={270}
              />
            </CollapsiblePanel>
          </div>
        </div>
      )}
    </div>
  );
}

function relativeValueOption(
  rows: CeteRelativeValueRow[],
  tokens: Record<string, string>,
): EChartsCoreOption {
  const ranked = rows
    .filter((row) => row.relativeValueBp != null)
    .sort((left, right) => (left.relativeValueBp ?? 0) - (right.relativeValueBp ?? 0));
  return {
    animation: false,
    tooltip: {
      trigger: "item",
      formatter: (params: unknown) => relativeValueTooltip(params),
    },
    grid: { left: 108, right: 38, top: 18, bottom: 48, containLabel: true },
    xAxis: {
      type: "value",
      name: "CETE yield − F-TIIE fair yield (bp)",
      nameLocation: "middle",
      nameGap: 34,
      axisLabel: { formatter: (value: number) => `${value > 0 ? "+" : ""}${formatNumber(value, 0)}` },
      splitLine: { show: true },
    },
    yAxis: {
      type: "category",
      data: ranked.map((row) => row.assetIdentifier),
      axisLabel: { width: 92, overflow: "truncate" },
    },
    series: [{
      name: "Relative value",
      type: "bar",
      barMaxWidth: 16,
      data: ranked.map((row) => ({
        name: row.assetIdentifier,
        value: row.relativeValueBp,
        maturityDate: row.maturityDate,
        itemStyle: {
          color: row.relativeValue === "cheap"
            ? tokens.success
            : row.relativeValue === "rich"
              ? tokens.negative
              : tokens.primary,
          borderRadius: row.relativeValueBp != null && row.relativeValueBp >= 0
            ? [0, 3, 3, 0]
            : [3, 0, 0, 3],
        },
      })),
    }],
  };
}

function relativeValueTooltip(params: unknown): string {
  const item = params as { name?: string; value?: number; data?: { maturityDate?: string } };
  const value = Number(item.value);
  return [
    `<strong>${item.name || "CETE"}</strong>`,
    `${value > 0 ? "+" : ""}${formatNumber(value, 2)} bp`,
    item.data?.maturityDate || "",
    value > 0 ? "Cheap to curve" : value < 0 ? "Rich to curve" : "On curve",
  ].filter(Boolean).join("<br/>");
}

function frameForRows(
  source: TabularFrame,
  rows: CeteRelativeValueRow[],
): TabularFrame {
  const selected = new Set(rows.map((row) => row.assetIdentifier));
  return {
    ...source,
    rows: source.rows.filter((row) => selected.has(String(row.asset_identifier ?? ""))),
  };
}

const CETE_UNIVERSE_COLUMNS = [
  "asset_identifier",
  "series",
  "maturity_date",
  "remaining_days",
  "cete_yield_percent",
  "fttiie_fair_yield_percent",
  "fttiie_discount_factor",
  "rv_bp",
  "relative_value",
  "clean_price",
  "liquidity",
] as const;

function selectFrameColumns(
  frame: TabularFrame,
  columns: readonly string[],
): TabularFrame {
  const selected = columns.filter((column) => frame.columns.includes(column));
  return {
    ...frame,
    columns: selected,
    fields: frame.fields?.filter((field) => selected.includes(String(field.key ?? ""))),
    rows: frame.rows.map((row) => Object.fromEntries(
      selected.map((column) => [column, row[column]]),
    )),
  };
}

async function loadCeteRelativeValue(
  valuationDate: string,
  signal: AbortSignal,
): Promise<CeteRelativeValueResponse> {
  const payload = await fixedIncomePricingPost<unknown>(
    "/workspace/fixed-income-analytics/cete-relative-value",
    {
      valuation_date: valuationDate || null,
      market_data_set: "default",
    },
    signal,
  );
  return CeteRelativeValueResponseSchema.parse(payload);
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
    : "—";
}

const ceteColumnHelp = {
  yield_rate: "Original observed Valmer CETE yield in percentage points.",
  cete_yield_percent: "Observed Valmer CETE yield used as the first spread leg.",
  fttiie_discount_factor: "F-TIIE discount factor from the valuation date to this exact CETE maturity.",
  fttiie_fair_yield_percent: "CETE-equivalent simple yield implied by F-TIIE: (1 / DF − 1) × 360 / days.",
  rv_bp: "Observed CETE yield minus F-TIIE fair yield. Positive is cheap; negative is rich.",
  status: "Ranked only when the CETE maturity is supported by the canonical F-TIIE curve; the API never extrapolates.",
};

const curveColumnHelp = {
  discount_factor: "Forward discount factor from the Valmer valuation date to this maturity, evaluated on the rebuilt canonical F-TIIE curve.",
  fttiie_fair_yield_percent: "CETE-equivalent Actual/360 simple yield derived from the discount factor.",
  is_source_node: "True when the chart point also coincides with a persisted F-TIIE curve node; CETE maturities are added as exact evaluation points.",
  plot_value: "Decimal fair yield consumed by the shared multi-curve chart.",
  rate_type: "The plotted quantity; cete_equivalent_simple_yield for this surface.",
};
