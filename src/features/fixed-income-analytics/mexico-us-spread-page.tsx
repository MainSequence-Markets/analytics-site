import type { EChartsCoreOption } from "echarts/core";
import { RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";

import { EChart } from "@/components/charts/echart";
import { useAssetActions } from "@/components/data-grid/asset-action-provider";
import { FrameGrid } from "@/components/data-grid/frame-grid";
import { CollapsiblePanel } from "@/components/ui/collapsible-panel";
import { EmptyState, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import { fixedIncomeCorePost } from "./providers/current-market-data-adapter";
import { useAsyncResource } from "@/lib/async-resource";

import {
  MexicoUSSpreadResponseSchema,
  latestPolicySnapshot,
  mexicoUSBenchmarks,
  mexicoUSSpreadSeries,
  mexicoUSStatistics,
  mexicoUSYieldSeries,
  policyDifferentialSeries,
  policyRateSeries,
  type MexicoUSBenchmark,
  type MexicoUSSpreadResponse,
  type MexicoUSSpreadStatistic,
  type MexicoUSSpreadWindow,
  type TimeSeriesDefinition,
} from "./mexico-us-spread-model";

const WINDOW_OPTIONS: Array<{ value: MexicoUSSpreadWindow; label: string }> = [
  { value: "1y", label: "1Y" },
  { value: "3y", label: "3Y" },
  { value: "5y", label: "5Y" },
];
const TENOR_COLORS: Record<string, string> = {
  "2Y": "#38bdf8",
  "5Y": "#22c55e",
  "10Y": "#f59e0b",
  "30Y": "#e879f9",
};

export function MexicoUSSpreadPage() {
  const [window, setWindow] = useState<MexicoUSSpreadWindow>("1y");
  const query = useAsyncResource({
    key: ["fixed-income-analytics", "mexico-us-spread", window],
    loader: (signal) => loadMexicoUSSpread(window, signal),
    staleTime: 60_000,
  });
  const benchmarks = useMemo(
    () => query.data ? mexicoUSBenchmarks(query.data.benchmarks) : [],
    [query.data],
  );
  const statistics = useMemo(
    () => query.data ? mexicoUSStatistics(query.data.statistics) : [],
    [query.data],
  );
  const statisticsByTenor = useMemo(
    () => new Map(statistics.map((statistic) => [statistic.tenor, statistic])),
    [statistics],
  );
  const yieldSeries = useMemo(
    () => query.data ? mexicoUSYieldSeries(query.data.yield_history) : [],
    [query.data],
  );
  const spreadSeries = useMemo(
    () => query.data ? mexicoUSSpreadSeries(query.data.spread_history) : [],
    [query.data],
  );
  const policyRates = useMemo(
    () => query.data ? policyRateSeries(query.data.policy_history) : [],
    [query.data],
  );
  const policyDifferential = useMemo(
    () => query.data ? policyDifferentialSeries(query.data.policy_history) : [],
    [query.data],
  );
  const policySnapshot = useMemo(
    () => query.data ? latestPolicySnapshot(query.data.policy_history) : null,
    [query.data],
  );

  return (
    <div className="mxus-page">
      <PageHeader
        eyebrow="Fixed Income Analytics"
        title="Mexico-US Spread"
        description="M-Bond yields against maturity-matched U.S. Treasury constant-maturity rates."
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

      <Panel title="Analysis window" note="Calendar-date alignment · no forward filling">
        <div className="mxus-toolbar">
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
              ? `Valmer benchmark date ${displayDate(query.data.valuation_date)}`
              : "Latest available benchmark date"}
          </span>
        </div>
      </Panel>

      <QueryMessage
        loading={query.isLoading}
        error={query.error}
        message="Loading M-Bond, Treasury, and policy-rate observations…"
      />

      {query.data && (
        <div className="mxus-results">
          <Panel
            title="Benchmark comparison"
            note="Spread = M-Bond yield minus U.S. Treasury yield, in basis points."
          >
            <BenchmarkComparisonTable
              benchmarks={benchmarks}
              statisticsByTenor={statisticsByTenor}
            />
          </Panel>

          <section className="mxus-signal-grid" aria-label="Mexico-US spread signals">
            {statistics.map((statistic) => (
              <SpreadSignalCard statistic={statistic} key={statistic.tenor} />
            ))}
          </section>

          <Panel title="Mexico-US spread history" note="Four independently aligned benchmark tenors">
            {spreadSeries.length ? (
              <EChart
                option={spreadChartOption(spreadSeries)}
                height={400}
                ariaLabel="Mexico-US benchmark spread history"
              />
            ) : (
              <EmptyState>No aligned benchmark spread observations are available.</EmptyState>
            )}
          </Panel>

          <Panel title="Benchmark yield history" note="Matched Mexican and U.S. source observations">
            {yieldSeries.length ? (
              <EChart
                option={yieldChartOption(yieldSeries)}
                height={410}
                ariaLabel="M-Bond and U.S. Treasury yield history"
              />
            ) : (
              <EmptyState>No aligned benchmark yield observations are available.</EmptyState>
            )}
          </Panel>

          <Panel
            title="Policy-rate differential"
            note="Banxico target minus the Federal Reserve target upper bound"
          >
            {policySnapshot ? (
              <>
                <div className="mxus-policy-summary">
                  <div><span>Banxico target</span><strong>{formatPercent(policySnapshot.banxicoRatePercent)}</strong></div>
                  <div><span>Fed upper bound</span><strong>{formatPercent(policySnapshot.fedRatePercent)}</strong></div>
                  <div><span>Differential</span><strong>{formatBp(policySnapshot.differentialBp)}</strong></div>
                  <small>As of {displayDate(policySnapshot.date)}</small>
                </div>
                <div className="mxus-policy-grid">
                  <EChart
                    option={policyRateChartOption(policyRates)}
                    height={320}
                    ariaLabel="Banxico and Federal Reserve policy-rate history"
                  />
                  <EChart
                    option={policyDifferentialChartOption(policyDifferential)}
                    height={320}
                    ariaLabel="Banxico-Fed policy differential history"
                  />
                </div>
              </>
            ) : (
              <EmptyState>Policy history will appear when both source series are available.</EmptyState>
            )}
          </Panel>

          <div className="mxus-detail-stack">
            <CollapsiblePanel
              title="Spread statistics"
              note="Population z-scores, entry bands, target, stop, extrema, and signal state."
              badge={`${query.data.statistics.rows.length} tenors`}
            >
              <FrameGrid
                frame={query.data.statistics}
                filename="mexico-us-spread-statistics.csv"
                height={390}
                columnHelp={statisticsColumnHelp}
              />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="Benchmark and source detail"
              note="Selected M-Bonds, source dates, matched yields, and identifiers."
              badge={`${query.data.benchmarks.rows.length} benchmarks`}
            >
              <FrameGrid
                frame={query.data.benchmarks}
                filename="mexico-us-benchmarks.csv"
                height={330}
              />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="Observed histories"
              note="Aligned source yields, calculated spreads, and policy observations."
              badge={`${query.data.spread_history.rows.length} spread rows`}
            >
              <ObservedHistoryViewer data={query.data} />
            </CollapsiblePanel>
            <CollapsiblePanel
              title="Source and calculation status"
              note="Independent source availability, alignment, and signal readiness."
              badge={`${query.data.source_status.rows.length} checks`}
            >
              <FrameGrid
                frame={query.data.source_status}
                filename="mexico-us-source-status.csv"
                height={280}
              />
            </CollapsiblePanel>
          </div>
        </div>
      )}
    </div>
  );
}

type HistoryDataset = "yields" | "spreads" | "policy";

function ObservedHistoryViewer({ data }: { data: MexicoUSSpreadResponse }) {
  const [selectedDataset, setSelectedDataset] = useState<HistoryDataset>("spreads");
  const datasets = [
    {
      key: "yields" as const,
      label: "Aligned yields",
      note: "Matched M-Bond and U.S. Treasury observations",
      frame: data.yield_history,
      filename: "mexico-us-yield-history.csv",
    },
    {
      key: "spreads" as const,
      label: "Calculated spreads",
      note: "M-Bond yield minus U.S. Treasury yield",
      frame: data.spread_history,
      filename: "mexico-us-spread-history.csv",
    },
    {
      key: "policy" as const,
      label: "Policy rates",
      note: "Banxico target and Federal Reserve upper bound",
      frame: data.policy_history,
      filename: "mexico-us-policy-history.csv",
    },
  ];
  const selected = datasets.find((dataset) => dataset.key === selectedDataset) ?? datasets[1];

  return (
    <div className="mxus-history-viewer">
      <div className="mxus-history-tabs" role="tablist" aria-label="Observed history datasets">
        {datasets.map((dataset) => (
          <button
            key={dataset.key}
            className="mxus-history-tab"
            type="button"
            role="tab"
            aria-label={`${dataset.label}, ${dataset.frame.rows.length.toLocaleString()} rows`}
            aria-selected={dataset.key === selected.key}
            data-active={dataset.key === selected.key}
            onClick={() => setSelectedDataset(dataset.key)}
          >
            <span>{dataset.label}</span>
            <small>{dataset.frame.rows.length.toLocaleString()} rows</small>
          </button>
        ))}
      </div>
      <div
        className="mxus-history-grid"
        role="tabpanel"
        aria-label={selected.label}
      >
        <p className="mxus-history-note">{selected.note}</p>
        <FrameGrid frame={selected.frame} filename={selected.filename} height={400} />
      </div>
    </div>
  );
}

function BenchmarkComparisonTable({
  benchmarks,
  statisticsByTenor,
}: {
  benchmarks: MexicoUSBenchmark[];
  statisticsByTenor: Map<string, MexicoUSSpreadStatistic>;
}) {
  const assetActions = useAssetActions();
  if (!benchmarks.length) return <EmptyState>No benchmark comparisons are available.</EmptyState>;
  return (
    <div className="mxus-table-wrap">
      <table className="mxus-table">
        <thead>
          <tr>
            <th>Tenor</th>
            <th>M-Bond</th>
            <th className="numeric">MX yield</th>
            <th>U.S. Treasury</th>
            <th className="numeric">US yield</th>
            <th className="numeric">Spread</th>
            <th>Common date</th>
          </tr>
        </thead>
        <tbody>
          {benchmarks.map((benchmark) => {
            const statistic = statisticsByTenor.get(benchmark.tenor);
            const tone = signalTone(statistic);
            return (
              <tr key={benchmark.tenor}>
                <td><b className="mxus-tenor" style={{ borderColor: TENOR_COLORS[benchmark.tenor] }}>{benchmark.tenor}</b></td>
                <td>
                  <button
                    className="mxus-asset-button"
                    onClick={(event) => assetActions.openFromElement(benchmark.mBondIdentifier, event.currentTarget)}
                    aria-label={`Open actions for ${benchmark.mBondIdentifier}`}
                  >
                    <strong>{benchmark.mBondSeries}</strong>
                    <small>{benchmark.mBondIdentifier}</small>
                  </button>
                </td>
                <td className="numeric"><strong>{formatPercent(benchmark.mBondYieldPercent)}</strong></td>
                <td>
                  <span className="mxus-treasury">
                    <strong>{benchmark.tenor} CMT</strong>
                    <small>{benchmark.treasuryIdentifier}</small>
                  </span>
                </td>
                <td className="numeric"><strong>{formatPercent(benchmark.treasuryYieldPercent)}</strong></td>
                <td className="numeric"><strong className="mxus-spread-value" data-tone={tone}>{formatBp(benchmark.spreadBp)}</strong></td>
                <td>{displayDate(benchmark.commonDate)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SpreadSignalCard({ statistic }: { statistic: MexicoUSSpreadStatistic }) {
  return (
    <article className="mxus-signal command-center-theme-surface" data-tone={signalTone(statistic)}>
      <header>
        <div><span>{statistic.tenor}</span><small>{statistic.observationCount} common dates</small></div>
        <b>{formatBp(statistic.currentBp)}</b>
      </header>
      <div className="mxus-signal-state"><strong>{statistic.action}</strong><span>{statistic.state}</span></div>
      <dl>
        <div><dt>Mean</dt><dd>{formatBp(statistic.meanBp)}</dd></div>
        <div><dt>Z score</dt><dd>{formatNumber(statistic.zScore, 2)}</dd></div>
        <div><dt>Target</dt><dd>{formatBp(statistic.targetBp)}</dd></div>
        <div><dt>Stop</dt><dd>{formatBp(statistic.stopBp)}</dd></div>
      </dl>
      <footer>
        <span>Range {formatBp(statistic.minimumBp)} to {formatBp(statistic.maximumBp)}</span>
        <span>Conviction {statistic.conviction}/5</span>
      </footer>
    </article>
  );
}

function spreadChartOption(series: TimeSeriesDefinition[]): EChartsCoreOption {
  return baseTimeSeriesOption(
    series.map((item) => ({
      ...item,
      color: TENOR_COLORS[item.name.split(" ")[0] ?? ""],
      lineType: "solid" as const,
    })),
    "Spread (bp)",
    "bp",
  );
}

function yieldChartOption(series: TimeSeriesDefinition[]): EChartsCoreOption {
  return baseTimeSeriesOption(
    series.map((item) => {
      const [market, tenor] = item.name.split(" ");
      return {
        ...item,
        color: TENOR_COLORS[tenor ?? ""],
        lineType: market === "US" ? "dashed" as const : "solid" as const,
      };
    }),
    "Yield (%)",
    "%",
  );
}

function policyRateChartOption(series: TimeSeriesDefinition[]): EChartsCoreOption {
  return baseTimeSeriesOption(
    series.map((item) => ({
      ...item,
      color: item.name.startsWith("Banxico") ? "#22c55e" : "#38bdf8",
      lineType: item.name.startsWith("Fed") ? "dashed" as const : "solid" as const,
    })),
    "Policy rate (%)",
    "%",
  );
}

function policyDifferentialChartOption(series: TimeSeriesDefinition[]): EChartsCoreOption {
  return baseTimeSeriesOption(
    series.map((item) => ({ ...item, color: "#f59e0b", lineType: "solid" as const })),
    "Differential (bp)",
    "bp",
  );
}

function baseTimeSeriesOption(
  series: Array<TimeSeriesDefinition & { color?: string; lineType: "solid" | "dashed" }>,
  axisName: string,
  unit: "bp" | "%",
): EChartsCoreOption {
  return {
    animation: false,
    color: series.flatMap((item) => item.color ? [item.color] : []),
    tooltip: {
      trigger: "axis",
      valueFormatter: (value: unknown) => `${formatNumber(Number(value), unit === "bp" ? 2 : 3)}${unit}`,
    },
    legend: { type: "scroll", top: 2, left: 8, right: 8 },
    grid: { left: 72, right: 24, top: 50, bottom: 58, containLabel: true },
    xAxis: { type: "time", boundaryGap: false, axisLabel: { hideOverlap: true } },
    yAxis: {
      type: "value",
      scale: true,
      name: axisName,
      axisLabel: { formatter: (value: number) => `${formatNumber(value, unit === "bp" ? 0 : 2)}${unit}` },
    },
    dataZoom: [{ type: "inside", filterMode: "none" }],
    series: series.map((item) => ({
      name: item.name,
      type: "line",
      showSymbol: false,
      symbol: "circle",
      lineStyle: { width: 1.8, type: item.lineType },
      itemStyle: { color: item.color },
      emphasis: { focus: "series" },
      data: item.data,
    })),
  };
}

async function loadMexicoUSSpread(
  window: MexicoUSSpreadWindow,
  signal: AbortSignal,
): Promise<MexicoUSSpreadResponse> {
  const payload = await fixedIncomeCorePost<unknown>(
    "/workspace/fixed-income-analytics/mexico-us-spread",
    { valuation_date: null, window, benchmark_overrides: {} },
    signal,
  );
  return MexicoUSSpreadResponseSchema.parse(payload);
}

function signalTone(statistic: MexicoUSSpreadStatistic | undefined): string {
  if (!statistic || statistic.status !== "ready") return "muted";
  if (statistic.zScore != null && statistic.zScore > 1.5) return "positive";
  if (statistic.zScore != null && statistic.zScore < -1.5) return "negative";
  return "neutral";
}

function formatBp(value: number | null): string {
  return value == null ? "—" : `${formatNumber(value, 2)} bp`;
}

function formatPercent(value: number | null): string {
  return value == null ? "—" : `${formatNumber(value, 3)}%`;
}

function formatNumber(value: number | null, digits: number): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function displayDate(value: string): string {
  if (!value) return "—";
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
}

const statisticsColumnHelp = {
  formula: "M-Bond yield minus the maturity-matched U.S. Treasury yield, converted from decimal rates to basis points.",
  observation_count: "Calendar dates where both source legs have an actual observation.",
  z_score: "Latest spread minus mean, divided by population standard deviation (ddof=0).",
  state: "Entry signals require at least 30 aligned observations and an absolute z-score above 1.5.",
  stop_bp: "For an entry, 0.75 sigma beyond the current spread in the adverse direction.",
  conviction: "Deterministic 1-to-5 score based on absolute z-score; zero means insufficient history.",
};
