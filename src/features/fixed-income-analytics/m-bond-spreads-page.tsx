import type { EChartsCoreOption } from "echarts/core";
import { RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";

import { EChart } from "@/components/charts/echart";
import { FrameGrid } from "@/components/data-grid/frame-grid";
import { CollapsiblePanel } from "@/components/ui/collapsible-panel";
import { EmptyState, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import { useAsyncResource } from "@/lib/async-resource";
import { fixedIncomeCorePost } from "./providers/current-market-data-adapter";

import {
  MBondSpreadsResponseSchema,
  mBondBenchmarkRows,
  mBondSpreadSeries,
  mBondSpreadStatistics,
  mBondYieldSeries,
  type MBondSpreadsResponse,
  type MBondSpreadStatistic,
  type MBondSpreadWindow,
  type TimeSeriesDefinition,
} from "./m-bond-spreads-model";

const WINDOW_OPTIONS: Array<{ value: MBondSpreadWindow; label: string }> = [
  { value: "1y", label: "1Y" },
  { value: "3y", label: "3Y" },
  { value: "5y", label: "5Y" },
];

export function MBondSpreadsPage() {
  const [window, setWindow] = useState<MBondSpreadWindow>("1y");
  const query = useAsyncResource({
    key: ["fixed-income-analytics", "m-bond-spreads", window],
    loader: (signal) => loadMBondSpreads(window, signal),
    staleTime: 60_000,
  });
  const benchmarks = useMemo(
    () => query.data ? mBondBenchmarkRows(query.data.benchmarks) : [],
    [query.data],
  );
  const statistics = useMemo(
    () => query.data ? mBondSpreadStatistics(query.data.statistics) : [],
    [query.data],
  );
  const yieldSeries = useMemo(
    () => query.data ? mBondYieldSeries(query.data.yield_history) : [],
    [query.data],
  );
  const spreadSeries = useMemo(
    () => query.data ? mBondSpreadSeries(query.data.spread_history) : [],
    [query.data],
  );

  return (
    <div className="m-bond-spreads-page">
      <PageHeader
        eyebrow="Fixed Income Analytics"
        title="M-Bond Curve Spreads"
        description="Track the current 2Y, 5Y, 10Y, and 30Y M-Bond benchmarks and their date-aligned curve spreads."
        actions={
          <button
            className={`button secondary${query.isFetching ? " is-loading" : ""}`}
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw size={14} /> {query.isFetching ? "Refreshing" : "Refresh"}
          </button>
        }
      />

      <Panel
        title="Analysis window"
        note="Valmer observations only. Missing dates are not padded or forward-filled."
      >
        <div className="m-bond-spreads-toolbar">
          <div className="tabs" role="group" aria-label="History window">
            {WINDOW_OPTIONS.map((option) => (
              <button
                className="tab"
                data-active={window === option.value}
                key={option.value}
                onClick={() => setWindow(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <span>
            {query.data
              ? `Valuation date ${displayDate(query.data.valuation_date)}`
              : "Latest available valuation date"}
          </span>
        </div>
      </Panel>

      <QueryMessage
        loading={query.isLoading}
        error={query.error}
        message="Selecting M-Bond benchmarks and aligning Valmer yield history…"
      />

      {query.data && (
        <div className="m-bond-spreads-results">
          <section className="m-bond-benchmark-strip" aria-label="Selected M-Bond benchmarks">
            {benchmarks.map((benchmark) => (
              <div className="m-bond-benchmark command-center-theme-surface" key={benchmark.targetTenor}>
                <div>
                  <span>{benchmark.targetTenor}</span>
                  <strong>{benchmark.series || benchmark.assetIdentifier}</strong>
                </div>
                <b>{formatNumber(benchmark.yieldRate, 3)}%</b>
                <small>
                  {benchmark.remainingYears.toFixed(2)}Y actual · {formatDistance(benchmark.tenorDistanceDays)} from target
                </small>
              </div>
            ))}
          </section>

          <section className="m-bond-signal-grid" aria-label="Curve spread signals">
            {statistics.map((statistic) => (
              <SpreadSignalCard statistic={statistic} key={statistic.spread} />
            ))}
          </section>

          <Panel
            title="Curve spread history"
            note="Every series is long-tenor yield minus short-tenor yield, in basis points, on pairwise common dates."
          >
            {spreadSeries.length ? (
              <EChart
                option={timeSeriesOption(spreadSeries, "bp")}
                height={410}
                ariaLabel="M-Bond curve spread history"
              />
            ) : (
              <EmptyState>No aligned spread observations are available.</EmptyState>
            )}
          </Panel>

          <Panel
            title="Benchmark yield history"
            note="Observed Valmer yields for the four bonds selected at the current valuation date."
          >
            {yieldSeries.length ? (
              <EChart
                option={timeSeriesOption(yieldSeries, "%")}
                height={360}
                ariaLabel="M-Bond benchmark yield history"
              />
            ) : (
              <EmptyState>No benchmark yield observations are available.</EmptyState>
            )}
          </Panel>

          <div className="m-bond-detail-stack">
            <CollapsiblePanel
              title="Benchmark selection detail"
              note="Actual instruments, maturity distance, current yield, and selection method."
              badge={`${query.data.benchmarks.rows.length} benchmarks`}
            >
              <FrameGrid
                frame={query.data.benchmarks}
                filename="m-bond-benchmarks.csv"
                height={300}
                columnHelp={benchmarkColumnHelp}
              />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="Spread statistics"
              note="Population z-scores, entry bands, target, stop, extrema, and signal state."
              badge={`${query.data.statistics.rows.length} spreads`}
            >
              <FrameGrid
                frame={query.data.statistics}
                filename="m-bond-spread-statistics.csv"
                height={380}
                columnHelp={statisticsColumnHelp}
              />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="Observed histories"
              note="Raw benchmark-yield and calculated spread observations used by the charts."
              badge={`${query.data.spread_history.rows.length} spread rows`}
            >
              <div className="m-bond-history-grids">
                <FrameGrid
                  frame={query.data.yield_history}
                  filename="m-bond-yield-history.csv"
                  height={320}
                />
                <FrameGrid
                  frame={query.data.spread_history}
                  filename="m-bond-spread-history.csv"
                  height={320}
                />
              </div>
            </CollapsiblePanel>
            <CollapsiblePanel
              title="Source and calculation status"
              note="Data coverage, alignment policy, and signal readiness."
              badge={`${query.data.source_status.rows.length} checks`}
            >
              <FrameGrid
                frame={query.data.source_status}
                filename="m-bond-spread-source-status.csv"
                height={260}
              />
            </CollapsiblePanel>
          </div>
        </div>
      )}
    </div>
  );
}

function SpreadSignalCard({ statistic }: { statistic: MBondSpreadStatistic }) {
  const tone = signalTone(statistic);
  return (
    <article className="m-bond-signal command-center-theme-surface" data-tone={tone}>
      <header>
        <div>
          <span>{statistic.spread}</span>
          <small>{statistic.observationCount} observations</small>
        </div>
        <b>{formatBp(statistic.currentBp)}</b>
      </header>
      <div className="m-bond-signal-state">
        <strong>{statistic.action}</strong>
        <span>{statistic.state}</span>
      </div>
      <dl>
        <div><dt>Mean</dt><dd>{formatBp(statistic.meanBp)}</dd></div>
        <div><dt>Z score</dt><dd>{formatNumber(statistic.zScore, 2)}</dd></div>
        <div><dt>Target</dt><dd>{formatBp(statistic.targetBp)}</dd></div>
        <div><dt>Stop</dt><dd>{formatBp(statistic.stopBp)}</dd></div>
      </dl>
      <footer>
        <span>Range {formatBp(statistic.minimumBp)} – {formatBp(statistic.maximumBp)}</span>
        <span>Conviction {statistic.conviction}/5</span>
      </footer>
    </article>
  );
}

function timeSeriesOption(
  series: TimeSeriesDefinition[],
  unit: "bp" | "%",
): EChartsCoreOption {
  return {
    animation: false,
    tooltip: {
      trigger: "axis",
      valueFormatter: (value: unknown) => `${formatNumber(Number(value), unit === "bp" ? 2 : 3)}${unit}`,
    },
    legend: { type: "scroll", top: 2, left: 8, right: 8 },
    grid: { left: 70, right: 26, top: 50, bottom: 58, containLabel: true },
    xAxis: {
      type: "time",
      boundaryGap: false,
      axisLabel: { hideOverlap: true },
    },
    yAxis: {
      type: "value",
      scale: true,
      name: unit === "bp" ? "Spread (bp)" : "Yield (%)",
      axisLabel: { formatter: (value: number) => `${formatNumber(value, unit === "bp" ? 0 : 2)}${unit}` },
    },
    dataZoom: [{ type: "inside", filterMode: "none" }],
    series: series.map((item) => ({
      name: item.name,
      type: "line",
      showSymbol: false,
      symbol: "circle",
      lineStyle: { width: 1.8 },
      emphasis: { focus: "series" },
      data: item.data,
    })),
  };
}

async function loadMBondSpreads(
  window: MBondSpreadWindow,
  signal: AbortSignal,
): Promise<MBondSpreadsResponse> {
  const payload = await fixedIncomeCorePost<unknown>(
    "/workspace/fixed-income-analytics/m-bond-spreads",
    {
      valuation_date: null,
      window,
      benchmark_overrides: {},
    },
    signal,
  );
  return MBondSpreadsResponseSchema.parse(payload);
}

function signalTone(statistic: MBondSpreadStatistic): string {
  if (statistic.status !== "ready") return "muted";
  if (statistic.zScore != null && statistic.zScore > 1.5) return "negative";
  if (statistic.zScore != null && statistic.zScore < -1.5) return "positive";
  return "neutral";
}

function formatBp(value: number | null): string {
  return value == null ? "—" : `${formatNumber(value, 2)} bp`;
}

function formatNumber(value: number | null, digits: number): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatDistance(value: number): string {
  const rounded = Math.round(value);
  return `${rounded.toLocaleString()}d`;
}

function displayDate(value: string): string {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
}

const benchmarkColumnHelp = {
  target_tenor: "The target point on the M-Bond curve.",
  asset_identifier: "The actual quoted type-M bond selected for this target. Click for asset actions.",
  remaining_years: "Actual remaining term from the valuation date to maturity.",
  tenor_distance_days: "Absolute distance between actual maturity and target tenor.",
  selection_method: "Nearest tenor is automatic; manual override is used only when explicitly requested through the API.",
};

const statisticsColumnHelp = {
  formula: "Every curve spread is long-tenor yield minus short-tenor yield, multiplied by 100 to basis points.",
  observation_count: "Number of dates where both legs have an actual Valmer yield.",
  z_score: "Current minus mean, divided by population standard deviation (ddof=0).",
  state: "Entries require at least 30 aligned observations and an absolute z-score above 1.5.",
  stop_bp: "For an entry, 0.75 sigma beyond the current level in the adverse direction.",
  conviction: "Deterministic 1-to-5 score based on the absolute z-score; zero means insufficient history.",
};
