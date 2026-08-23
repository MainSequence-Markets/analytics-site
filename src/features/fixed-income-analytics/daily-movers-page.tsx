import type { EChartsCoreOption, EChartsType } from "echarts/core";
import { RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import { EChart } from "@/components/charts/echart";
import { useAssetActions } from "@/components/data-grid/asset-action-provider";
import { EmptyState, KpiGrid, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import { useWorkspaceUniverse } from "@/features/portfolio-analytics/universe";
import { universeGroupUids, universePortfolioUids } from "@/lib/universe/model";
import { fixedIncomePost } from "./providers/current-market-data-adapter";
import { TabularFrameSchema, type TabularFrame } from "@/lib/api/types";
import { useAsyncResource } from "@/lib/async-resource";
import { useCommandCenterTheme } from "@/themes/use-command-center-theme";

import {
  dailyMoverBoardSections,
  dailyMoverTreemapData,
  dailyMoverRows,
  selectDailyMoverUniverse,
  type DailyMoverDisplayMode,
  type DailyMoverBoardSection,
  type DailyMoverRow,
  type DailyMoverSegment,
  type DailyMoverTreemapNode,
  type DailyMoverTreemapSection,
  type DailyMoverView,
} from "./daily-movers-model";
import { DailyMoversTableBoard } from "./daily-movers-table-board";

const TOP_N_OPTIONS = [10, 15, 20, 50] as const;
type ThemeTokens = ReturnType<typeof useCommandCenterTheme>["tokens"];

export function DailyMoversPage() {
  const workspace = useWorkspaceUniverse();
  const [topN, setTopN] = useState<(typeof TOP_N_OPTIONS)[number]>(10);
  const [view, setView] = useState<DailyMoverView>("top");
  const [segment, setSegment] = useState<DailyMoverSegment>("All");
  const [displayMode, setDisplayMode] = useState<DailyMoverDisplayMode>("treemap");
  const scope = useMemo(() => {
    if (workspace.commit?.mode === "active") {
      return {
        scope: "portfolio_universe" as const,
        groupUids: universeGroupUids(workspace.commit.universe),
        portfolioUids: universePortfolioUids(workspace.commit.universe),
      };
    }
    return { scope: "market" as const, groupUids: [], portfolioUids: [] };
  }, [workspace.commit]);
  const query = useAsyncResource({
    key: ["fixed-income-analytics", "daily-movers", topN, workspace.commit?.revision ?? "market"],
    loader: (signal) => loadDailyMovers(topN, scope, signal),
    staleTime: 60_000,
  });
  const rows = useMemo(() => dailyMoverRows(query.data), [query.data]);
  const selectedRows = useMemo(
    () => selectDailyMoverUniverse(rows, { segment, view, topN }),
    [rows, segment, topN, view],
  );
  const boardSections = useMemo(
    () => dailyMoverBoardSections(rows, { segment, view, topN }),
    [rows, segment, topN, view],
  );
  const treemapData = useMemo(
    () => dailyMoverTreemapData(selectedRows, { segment, view }),
    [selectedRows, segment, view],
  );
  const context = sourceContext(query.data);
  const currentDate = displayDate(context.current_date);
  const previousDate = displayDate(context.previous_date);

  return (
    <>
      <PageHeader
        eyebrow="Fixed Income Analytics"
        title="Daily Movers"
        description="Compare the latest two Valmer vector dates. Fixed-rate instruments are ranked by yield change and floating-rate instruments by spread change."
        actions={
          <button
            className="button secondary"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        }
      />

      <div className="daily-movers-key" role="note" aria-label="Daily Movers key">
        <strong>Key:</strong>
        <span>Change in <b data-tone="spread">Spread</b> for floating-rate instruments</span>
        <span aria-hidden="true">·</span>
        <span>Change in <b data-tone="yield">Yield</b> for fixed-rate instruments</span>
        <span aria-hidden="true">·</span>
        <span><b data-tone="decrease">Green</b> = decrease</span>
        <span aria-hidden="true">·</span>
        <span><b data-tone="increase">Red</b> = increase</span>
      </div>

      <Panel
        title="Market comparison"
        note="Decreases are favorable-rate moves shown in green; increases are shown in red."
      >
        <div className="daily-movers-controls">
          <label className="field">
            <span>Provider</span>
            <select className="select" value="valmer" disabled aria-label="Market data provider">
              <option value="valmer">Valmer</option>
            </select>
          </label>
          <label className="field">
            <span>Ranking depth</span>
            <select
              className="select"
              value={topN}
              onChange={(event) => setTopN(Number(event.target.value) as typeof topN)}
            >
              {TOP_N_OPTIONS.map((value) => (
                <option value={value} key={value}>Top {value}</option>
              ))}
            </select>
          </label>
          <ControlTabs
            label="Ranking scope"
            value={view}
            options={[
              { value: "top", label: "Top Movers" },
              { value: "security-type", label: "By Security Type" },
            ]}
            onChange={(value) => setView(value as DailyMoverView)}
          />
          <ControlTabs
            label="Market segment"
            value={segment}
            options={[
              { value: "All", label: "All" },
              { value: "Government", label: "Government" },
              { value: "Corporate", label: "Corporate" },
            ]}
            onChange={(value) => setSegment(value as DailyMoverSegment)}
          />
          <ControlTabs
            label="Display"
            value={displayMode}
            options={[
              { value: "table", label: "Table" },
              { value: "treemap", label: "Treemap" },
            ]}
            onChange={(value) => setDisplayMode(value as DailyMoverDisplayMode)}
          />
        </div>
      </Panel>

      <QueryMessage loading={query.isLoading} error={query.error} message="Loading Valmer movers…" />
      {query.data && (
        <>
          <KpiGrid
            values={{
              current_date: currentDate,
              previous_date: previousDate,
              compared_instruments: numericContext(context.compared_instruments),
              increases: numericContext(context.increases),
              decreases: numericContext(context.decreases),
            }}
          />
          <DailyMoversOutput
            displayMode={displayMode}
            rows={selectedRows}
            boardSections={boardSections}
            treemapData={treemapData}
            topN={topN}
            view={view}
            segment={segment}
          />
        </>
      )}
    </>
  );
}

function DailyMoversOutput({
  displayMode,
  rows,
  boardSections,
  treemapData,
  view,
  segment,
  topN,
}: {
  displayMode: DailyMoverDisplayMode;
  rows: DailyMoverRow[];
  boardSections: DailyMoverBoardSection[];
  treemapData: DailyMoverTreemapSection[];
  view: DailyMoverView;
  segment: DailyMoverSegment;
  topN: number;
}) {
  const title = displayMode === "table" ? "Mover board" : "Mover treemap";
  const rankingScope = view === "top" ? `Top ${topN}` : `Top ${topN} per security type`;
  const boardRowCount = boardSections.reduce((total, section) => total + section.rows, 0);
  const note =
    displayMode === "table"
      ? `${boardRowCount} ranked instruments · ${segment} · ${rankingScope} in each market section`
      : "One treemap per instrument type. Tile size is absolute bp move; color shows the daily direction.";
  const hasRows = displayMode === "table" ? boardRowCount > 0 : rows.length > 0;
  return (
    <Panel title={title} note={note}>
      {!hasRows ? (
        <EmptyState>No movers match these filters.</EmptyState>
      ) : displayMode === "table" ? (
        <DailyMoversTableBoard sections={boardSections} view={view} />
      ) : (
        <DailyMoversTreemap data={treemapData} />
      )}
    </Panel>
  );
}

function DailyMoversTreemap({ data }: { data: DailyMoverTreemapSection[] }) {
  const populatedSections = data.filter((section) => section.data.length > 0);

  return (
    <div className="daily-movers-chart-surface">
      <div className="daily-movers-legend" aria-label="Daily Movers treemap legend">
        <span><i data-tone="decrease" /> Decrease</span>
        <span><i data-tone="increase" /> Increase</span>
      </div>
      <div className="daily-movers-treemap-grid">
        {data.map((section) => (
          <DailyMoversTreemapSectionView section={section} key={section.key} />
        ))}
      </div>
      {!populatedSections.length && <EmptyState>No movers match these filters.</EmptyState>}
    </div>
  );
}

function DailyMoversTreemapSectionView({
  section,
}: {
  section: DailyMoverTreemapSection;
}) {
  const assetActions = useAssetActions();
  const { tokens } = useCommandCenterTheme();
  const option = useMemo(
    () => dailyMoversTreemapOption(section.data, tokens),
    [section.data, tokens],
  );
  const handleReady = useCallback((chart: EChartsType) => {
    const handleClick = (rawEvent: unknown) => {
      const event = rawEvent as {
        data?: unknown;
        event?: { event?: unknown; offsetX?: number; offsetY?: number };
      };
      const assetIdentifier = treemapAssetIdentifier(event.data);
      if (!assetIdentifier) return;
      const browserEvent = event.event?.event instanceof MouseEvent ? event.event.event : undefined;
      const bounds = chart.getDom().getBoundingClientRect();
      assetActions.openAtPoint(
        assetIdentifier,
        browserEvent?.clientX ?? bounds.left + (event.event?.offsetX ?? bounds.width / 2),
        browserEvent?.clientY ?? bounds.top + (event.event?.offsetY ?? bounds.height / 2),
      );
    };
    chart.on("click", handleClick);
    return () => chart.off("click", handleClick);
  }, [assetActions]);
  const ariaLabel = `${section.title} treemap`;

  return (
    <div className="daily-movers-treemap-section" data-rate-type={section.rateType.toLowerCase()}>
      <div className="daily-movers-treemap-header">
        <div>
          <strong>{section.title}</strong>
          <span>{section.note}</span>
        </div>
      </div>
      {section.data.length ? (
        <EChart
          option={option}
          height={280}
          ariaLabel={ariaLabel}
          onReady={handleReady}
        />
      ) : (
        <div className="daily-movers-treemap-empty">No {section.rateType.toLowerCase()}-rate movers</div>
      )}
    </div>
  );
}

function ControlTabs({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="field daily-movers-tab-field">
      <span>{label}</span>
      <div className="tabs daily-movers-tabs" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            className="tab"
            data-active={value === option.value}
            key={option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

async function loadDailyMovers(
  topN: number,
  scope: {
    scope: "market" | "portfolio_universe";
    groupUids: string[];
    portfolioUids: string[];
  },
  signal: AbortSignal,
): Promise<TabularFrame> {
  const payload = await fixedIncomePost<unknown>(
    "/workspace/fixed-income-analytics/daily-movers",
    {
      top_n: topN,
      scope: scope.scope,
      group_uids: scope.groupUids,
      portfolio_uids: scope.portfolioUids,
    },
    signal,
  );
  return TabularFrameSchema.parse(payload);
}

function sourceContext(frame: TabularFrame | undefined): Record<string, unknown> {
  const source = frame?.source;
  if (!source || typeof source !== "object") return {};
  const context = source.context;
  return context && typeof context === "object" && !Array.isArray(context)
    ? context as Record<string, unknown>
    : {};
}

function numericContext(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function displayDate(value: unknown): string {
  if (typeof value !== "string") return "Unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unavailable"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

function dailyMoversTreemapOption(
  data: DailyMoverTreemapNode[],
  tokens: ThemeTokens,
): EChartsCoreOption {
  const maxAbsDelta = Math.max(1, ...data.map((node) => Math.abs(node.deltaBp ?? 0)));
  const chartData = colorTreemapNodes(data, tokens, maxAbsDelta);
  return {
    tooltip: {
      trigger: "item",
      formatter: (params: { data?: unknown; treePathInfo?: Array<{ name: string }> }) => {
        const node = params.data as DailyMoverTreemapNode | undefined;
        if (!node?.assetIdentifier) {
          return escapeHtml(params.treePathInfo?.map((item) => item.name).join(" / ") ?? "");
        }
        return [
          `<strong>${escapeHtml(node.assetIdentifier)}</strong>`,
          `<span>${escapeHtml(node.name)} · ${escapeHtml(node.securityType ?? "")}</span>`,
          `<span>${escapeHtml(node.metric ?? "")}: ${formatPercent(node.previousValue)} -> ${formatPercent(node.currentValue)}</span>`,
          `<span>Change: ${formatSigned(node.deltaBp)} bp (${formatSigned(node.deltaPercent)}%)</span>`,
          `<span>Rank: ${node.rank ?? "n/a"} · ${escapeHtml(node.issuer ?? "")}</span>`,
        ].join("<br />");
      },
    },
    series: [
      {
        type: "treemap",
        data: chartData,
        top: 2,
        right: 2,
        bottom: 2,
        left: 2,
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        label: {
          show: true,
          color: tokens.foreground,
          fontSize: 10,
          overflow: "truncate",
          formatter: "{b}",
        },
        itemStyle: {
          borderColor: tokens.background,
          borderWidth: 1,
          gapWidth: 1,
        },
        emphasis: {
          label: { show: true, color: tokens.foreground },
          itemStyle: { shadowBlur: 14, shadowColor: "rgba(0,0,0,.34)" },
        },
      },
    ],
  };
}

function colorTreemapNodes(
  nodes: DailyMoverTreemapNode[],
  tokens: ThemeTokens,
  maxAbsDelta: number,
): Array<DailyMoverTreemapNode & { itemStyle?: { color: string } }> {
  return nodes.map((node) => {
    return {
      ...node,
      itemStyle: {
        color: node.deltaBp == null
          ? mixHex(tokens.card, tokens.muted, 0.36)
          : signedMoverColor(node.deltaBp, tokens, maxAbsDelta),
      },
    };
  });
}

function signedMoverColor(deltaBp: number, tokens: ThemeTokens, maxAbsDelta: number): string {
  const intensity = Math.min(0.88, Math.max(0.32, Math.abs(deltaBp) / maxAbsDelta));
  const base = deltaBp < 0 ? tokens.success : tokens.negative;
  return mixHex(tokens.card, base, intensity);
}

function treemapAssetIdentifier(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const assetIdentifier = (value as { assetIdentifier?: unknown }).assetIdentifier;
  return typeof assetIdentifier === "string" ? assetIdentifier : "";
}

function formatPercent(value: number | undefined): string {
  return value == null ? "n/a" : `${value.toFixed(4)}%`;
}

function formatSigned(value: number | null | undefined): string {
  if (value == null) return "n/a";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

function mixHex(from: string, to: string, ratio: number): string {
  const left = parseHex(from);
  const right = parseHex(to);
  if (!left || !right) return to;
  const clamped = Math.min(1, Math.max(0, ratio));
  const mixed = left.map((value, index) => Math.round(value + (right[index] - value) * clamped));
  return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
}

function parseHex(color: string): [number, number, number] | null {
  const normalized = color.trim().replace(/^#/, "");
  if (!/^[\da-f]{6}$/i.test(normalized)) return null;
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "\"":
        return "&quot;";
      default:
        return "&#039;";
    }
  });
}
