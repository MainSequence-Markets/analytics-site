import type { EChartsCoreOption, EChartsType } from "echarts/core";
import { useCallback, useMemo } from "react";
import { getThemeCategoricalPalette } from "@dev-mainsequence/command-center-sdk/theme/data-viz";

import { EChart } from "@/components/charts/echart";
import type { TabularFrame } from "@/lib/api/types";
import {
  curveNodeDays,
  curveShockNodes,
  isShockableCurveNode,
  normalizeCurveBump,
  removeCurveBumpAnchor,
  setCurveBumpAnchor,
  totalCurveBumpBp,
  type CurveBump,
} from "@/lib/curves/curve-shapes";
import { frameRows } from "@/lib/frames/utils";
import { useCommandCenterTheme } from "@/themes/use-command-center-theme";

type CurveNodeRow = Record<string, unknown>;

export type CurveKeyNodePanel = {
  panel: string;
  panelLabel: string;
  unit: string | null;
  curveCount: number;
  rows: CurveNodeRow[];
  option: EChartsCoreOption;
};

export function CurveKeyNodesChart({
  baseFrame,
  editableCurves,
  curveBumps,
  instrumentRows,
  onCurveBumpChange,
}: {
  baseFrame?: TabularFrame;
  editableCurves?: readonly string[];
  curveBumps?: Record<string, CurveBump>;
  instrumentRows?: Record<string, unknown>[];
  onCurveBumpChange?: (curveIdentifier: string, bump: CurveBump) => void;
}) {
  const { dataViz, tokens } = useCommandCenterTheme();
  const palette = useMemo(() => getThemeCategoricalPalette(dataViz, 12), [dataViz]);
  const panels = useMemo(
    () => buildCurveKeyNodePanels(
      frameRows(baseFrame),
      [],
      palette,
      { curveBumps, editableCurves, instrumentRows },
    ),
    [baseFrame, curveBumps, editableCurves, instrumentRows, palette],
  );

  if (!panels.length) {
    return <div className="empty">No chartable construction nodes were returned.</div>;
  }

  return (
    <div className="curve-key-node-curves">
      {panels.map((panel) => (
        <CurvePanel
          key={`${panel.panel}:${panel.unit ?? ""}`}
          panel={panel}
          palette={palette}
          editableCurves={editableCurves}
          curveBumps={curveBumps}
          handleFill={tokens.background}
          onCurveBumpChange={onCurveBumpChange}
        />
      ))}
    </div>
  );
}

function CurvePanel({
  panel,
  palette,
  editableCurves,
  curveBumps,
  handleFill,
  onCurveBumpChange,
}: {
  panel: CurveKeyNodePanel;
  palette: readonly string[];
  editableCurves?: readonly string[];
  curveBumps?: Record<string, CurveBump>;
  handleFill: string;
  onCurveBumpChange?: (curveIdentifier: string, bump: CurveBump) => void;
}) {
  const configureDragging = useCallback((chart: EChartsType) => {
    if (panel.panel !== "key_rate" || !editableCurves?.length || !onCurveBumpChange) return;
    installCurveDragHandles({
      chart,
      rows: panel.rows,
      curveIdentifiers: editableCurves,
      bumps: curveBumps,
      palette,
      handleFill,
      onCurveBumpChange,
    });
  }, [curveBumps, editableCurves, handleFill, onCurveBumpChange, palette, panel]);

  const draggable = panel.panel === "key_rate" && Boolean(
    editableCurves?.length && onCurveBumpChange,
  );
  return (
    <section className="curve-key-node-chart" data-draggable={draggable}>
      <EChart
        option={panel.option}
        height={420}
        ariaLabel={`${panel.panelLabel}: ${panel.curveCount} curves and ${panel.rows.length} construction nodes${draggable ? "; all shockable curve nodes are vertically draggable" : ""}`}
        onReady={draggable ? configureDragging : undefined}
        onResize={draggable ? configureDragging : undefined}
      />
    </section>
  );
}

function localScenarioRows(
  baseRows: CurveNodeRow[],
  curveBumps: Record<string, CurveBump>,
  editableCurves: readonly string[] = [],
): CurveNodeRow[] {
  const editable = new Set(editableCurves);
  return baseRows.flatMap((row) => {
    if (!isShockableCurveNode(row)) return [];
    const curve = String(row.curve_identifier ?? "");
    const days = curveNodeDays(row);
    const value = finiteNumber(row.plot_value);
    if (!curve || days == null || value == null) return [];
    const bump = curveBumps[curve];
    const totalBp = totalCurveBumpBp(days, bump);
    const showScenario = editable.has(curve) || Math.abs(totalBp) > 1e-12;
    if (!showScenario) return [];
    return [{
      ...row,
      plot_value: value + totalBp / 10_000,
      bump_bp: totalBp,
      requested_bump_bp: totalBp,
    }];
  });
}

function installCurveDragHandles({
  chart,
  rows,
  curveIdentifiers,
  bumps,
  palette,
  handleFill,
  onCurveBumpChange,
}: {
  chart: EChartsType;
  rows: CurveNodeRow[];
  curveIdentifiers: readonly string[];
  bumps?: Record<string, CurveBump>;
  palette: readonly string[];
  handleFill: string;
  onCurveBumpChange: (curveIdentifier: string, bump: CurveBump) => void;
}) {
  const baseRows = rows.filter((row) => String(row._leg ?? "") === "Base");
  const plottedCurveIdentifiers = [
    ...new Set(baseRows.map((row) => String(row.curve_identifier ?? ""))),
  ].filter(Boolean).sort();
  const mutableBumps = Object.fromEntries(curveIdentifiers.map((curve) => [
    curve,
    normalizeCurveBump(bumps?.[curve]),
  ]));

  const updateScenarioSeries = (curveIdentifier: string) => {
    const nodes = curveShockNodes(baseRows, curveIdentifier);
    chart.setOption({
      animation: false,
      series: [{
        id: curveSeriesId(curveIdentifier, "Scenario"),
        data: scenarioSeriesData(nodes, mutableBumps[curveIdentifier]),
      }],
    });
  };

  const elements = curveIdentifiers.flatMap((curveIdentifier) => {
    const nodes = curveShockNodes(baseRows, curveIdentifier);
    const colorIndex = Math.max(0, plottedCurveIdentifiers.indexOf(curveIdentifier));
    const color = palette[colorIndex % Math.max(1, palette.length)] ?? "#7aa2f7";
    return nodes.map((node, index) => {
      const bump = mutableBumps[curveIdentifier];
      const value = node.baseValue + totalCurveBumpBp(node.days, bump) / 10_000;
      const pixel = chart.convertToPixel({ gridIndex: 0 }, [node.years, value]);
      const anchored = Object.prototype.hasOwnProperty.call(bump.keyrate_bp, node.key);
      return {
        id: `curve-drag:${curveIdentifier}:${node.key}:${index}`,
        type: "circle",
        x: Array.isArray(pixel) ? pixel[0] : 0,
        y: Array.isArray(pixel) ? pixel[1] : 0,
        shape: { r: anchored ? 5 : 3.5 },
        draggable: "vertical",
        cursor: "ns-resize",
        z: 100,
        style: {
          fill: anchored ? color : handleFill,
          stroke: color,
          lineWidth: anchored ? 1.5 : 1,
          opacity: anchored ? 0.95 : 0.68,
        },
        ondrag: function (this: DragElementContext) {
          if (typeof this.y !== "number" || !Number.isFinite(this.y)) return;
          const originalPixel = chart.convertToPixel(
            { gridIndex: 0 },
            [node.years, node.baseValue],
          );
          if (!Array.isArray(originalPixel)) return;
          const point = chart.convertFromPixel(
            { gridIndex: 0 },
            [originalPixel[0], this.y],
          );
          if (!Array.isArray(point) || !Number.isFinite(Number(point[1]))) return;
          const desiredTotalBp = Math.round((Number(point[1]) - node.baseValue) * 10_000);
          mutableBumps[curveIdentifier] = setCurveBumpAnchor(
            mutableBumps[curveIdentifier],
            node,
            desiredTotalBp,
          );
          const snappedPixel = chart.convertToPixel(
            { gridIndex: 0 },
            [node.years, node.baseValue + desiredTotalBp / 10_000],
          );
          if (Array.isArray(snappedPixel)) {
            this.x = originalPixel[0];
            this.y = snappedPixel[1];
          }
          updateScenarioSeries(curveIdentifier);
          chart.dispatchAction({
            type: "showTip",
            seriesId: curveSeriesId(curveIdentifier, "Scenario"),
            dataIndex: index,
          });
        },
        ondragend: () => onCurveBumpChange(
          curveIdentifier,
          mutableBumps[curveIdentifier],
        ),
        ondblclick: () => {
          mutableBumps[curveIdentifier] = removeCurveBumpAnchor(
            mutableBumps[curveIdentifier],
            node.key,
          );
          updateScenarioSeries(curveIdentifier);
          onCurveBumpChange(curveIdentifier, mutableBumps[curveIdentifier]);
        },
      };
    });
  });
  chart.setOption(
    { graphic: { elements } } as EChartsCoreOption,
    { replaceMerge: ["graphic"] },
  );
}

type DragElementContext = {
  x?: number;
  y?: number;
};

function scenarioSeriesData(
  nodes: ReturnType<typeof curveShockNodes>,
  bump: CurveBump,
) {
  return nodes.map((node) => {
    const totalBp = totalCurveBumpBp(node.days, bump);
    const value = node.baseValue + totalBp / 10_000;
    return {
      value: [node.years, value],
      node: {
        ...node.row,
        _leg: "Scenario",
        _years: node.years,
        _value: value,
        bump_bp: totalBp,
        requested_bump_bp: totalBp,
      },
    };
  });
}

function curveSeriesId(curveIdentifier: string, leg: string): string {
  return `curve:${curveIdentifier}:${leg.toLowerCase()}`;
}

export function buildCurveKeyNodePanels(
  baseRows: CurveNodeRow[],
  scenarioRows: CurveNodeRow[],
  palette: readonly string[] = [],
  options: {
    curveBumps?: Record<string, CurveBump>;
    editableCurves?: readonly string[];
    instrumentRows?: CurveNodeRow[];
  } = {},
): CurveKeyNodePanel[] {
  const previewRows = options.curveBumps === undefined
    ? scenarioRows.filter((row) => Math.abs(finiteNumber(row.bump_bp) ?? 0) > 1e-12)
    : localScenarioRows(baseRows, options.curveBumps, options.editableCurves);
  const normalized = [
    ...normalizeRows(baseRows, "Base"),
    ...normalizeRows(previewRows, "Scenario"),
  ].filter((row) => String(row.plot_panel ?? "") !== "price");
  const grouped = new Map<string, CurveNodeRow[]>();
  for (const row of normalized) {
    const panel = String(row.plot_panel ?? "quote");
    const unit = optionalString(row.plot_unit);
    const groupUnit = panel === "key_rate" || panel === "basis_spread" ? "decimal" : unit;
    const key = `${panel}\u0000${groupUnit ?? ""}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(row);
  }

  return [...grouped.entries()]
    .map(([key, rows]) => {
      const [panel, unit] = key.split("\u0000");
      const curveCount = new Set(rows.map((row) => String(row.curve_identifier ?? "Unresolved curve"))).size;
      return {
        panel,
        panelLabel: panelTitle(panel),
        unit: unit || null,
        curveCount,
        rows,
        option: curveKeyNodeOption(
          rows,
          panel,
          palette,
          options.curveBumps,
          options.instrumentRows,
        ),
      };
    })
    .sort((left, right) =>
      `${panelRank(left.panel)}:${left.panel}`.localeCompare(
        `${panelRank(right.panel)}:${right.panel}`,
      ),
    );
}

function normalizeRows(rows: CurveNodeRow[], leg: "Base" | "Scenario"): CurveNodeRow[] {
  return rows.flatMap((row) => {
    const years = finiteNumber(row.years_to_maturity);
    const value = finiteNumber(row.plot_value);
    if (years == null || value == null) return [];
    return [{
      ...row,
      _leg: leg,
      _years: years,
      _value: value,
      _days: curveNodeDays(row),
    }];
  });
}

function curveKeyNodeOption(
  rows: CurveNodeRow[],
  panel: string,
  palette: readonly string[],
  curveBumps: Record<string, CurveBump> = {},
  instrumentRows: CurveNodeRow[] = [],
): EChartsCoreOption {
  const ratePanel = panel === "key_rate" || panel === "basis_spread";
  const grouped = new Map<string, CurveNodeRow[]>();
  for (const row of rows) {
    const curve = String(row.curve_identifier ?? "Unresolved curve");
    const leg = String(row._leg ?? "Base");
    const key = `${curve}\u0000${leg}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(row);
  }
  const curveIdentifiers = [
    ...new Set(rows.map((row) => String(row.curve_identifier ?? "Unresolved curve"))),
  ].sort();
  const curveColor = new Map(
    curveIdentifiers.map((curve, index) => [
      curve,
      palette.length ? palette[index % palette.length] : undefined,
    ]),
  );
  const curveSeries = [...grouped.entries()].map(([key, seriesRows]) => {
    const [curve, leg] = key.split("\u0000");
    const sortedRows = [...seriesRows].sort(
      (left, right) => Number(left._years) - Number(right._years),
    );
    const color = curveColor.get(curve);
    const scenario = leg === "Scenario";
    const hasScenario = grouped.has(`${curve}\u0000Scenario`);
    return {
      id: curveSeriesId(curve, leg),
      name: scenario || !hasScenario ? curve : `${curve} · Base`,
      type: "line",
      showSymbol: scenario || !hasScenario,
      symbol: "circle",
      symbolSize: scenario ? 4 : 3,
      lineStyle: {
        width: scenario || !hasScenario ? 2 : 1.25,
        type: scenario || !hasScenario ? "solid" : "dashed",
        opacity: scenario || !hasScenario ? 1 : 0.35,
        ...(color ? { color } : {}),
      },
      itemStyle: {
        borderWidth: 1,
        ...(color ? { color, borderColor: color } : {}),
      },
      emphasis: { focus: "series", scale: 1.15 },
      z: scenario ? 3 : 1,
      connectNulls: false,
      smooth: false,
      label: { show: false },
      data: sortedRows.map((row) => ({
        value: [row._years, row._value],
        node: row,
      })),
    };
  });
  const instrumentSeries = panel === "key_rate"
    ? instrumentYieldSeries(rows, instrumentRows, curveBumps, curveColor)
    : [];

  return {
    animationDuration: 220,
    tooltip: {
      trigger: "item",
      confine: true,
      formatter: (params: unknown) => nodeTooltip(params, ratePanel),
    },
    legend: {
      type: "scroll",
      top: 0,
      left: 0,
      right: 0,
      itemWidth: 18,
      itemHeight: 8,
      data: curveIdentifiers,
    },
    grid: { left: 68, right: 30, top: 62, bottom: 54, containLabel: true },
    xAxis: {
      type: "value",
      name: "Years to maturity",
      nameLocation: "middle",
      nameGap: 34,
      min: 0,
      axisLabel: { formatter: (value: number) => formatYears(value) },
    },
    yAxis: {
      type: "value",
      scale: true,
      name: ratePanel ? "Yield / rate" : undefined,
      axisLabel: {
        formatter: (value: number) => ratePanel ? formatPercent(value) : formatNumber(value),
      },
    },
    series: [...curveSeries, ...instrumentSeries],
  } as EChartsCoreOption;
}

function instrumentYieldSeries(
  rows: CurveNodeRow[],
  instrumentRows: CurveNodeRow[],
  curveBumps: Record<string, CurveBump>,
  curveColor: Map<string, string | undefined>,
) {
  const baseNodesByCurve = new Map<string, CurveNodeRow[]>();
  for (const row of rows) {
    if (String(row._leg ?? "") !== "Base") continue;
    const curve = String(row.curve_identifier ?? "").trim();
    if (!curve) continue;
    if (!baseNodesByCurve.has(curve)) baseNodesByCurve.set(curve, []);
    baseNodesByCurve.get(curve)!.push(row);
  }

  const groupedLinks = new Map<string, {
    row: CurveNodeRow;
    roles: Set<string>;
    indexes: Set<string>;
  }>();
  for (const row of instrumentRows) {
    if (String(row.status ?? "").toLowerCase() !== "ready") continue;
    const curve = String(row.curve_identifier ?? "").trim();
    const asset = String(row.asset_identifier ?? "").trim();
    const maturity = String(row.instrument_maturity_date ?? "").trim();
    const instrumentYield = decimalInstrumentYield(row);
    if (
      !curve ||
      !asset ||
      !maturity ||
      instrumentYield == null ||
      String(row.instrument_yield_status ?? "").toLowerCase() !== "available" ||
      !baseNodesByCurve.has(curve)
    ) continue;
    const portfolio = String(
      row.portfolio_uid ?? row.portfolio_identifier ?? row.portfolio_name ?? "",
    );
    const key = `${curve}\u0000${portfolio}\u0000${asset}\u0000${maturity}`;
    if (!groupedLinks.has(key)) {
      groupedLinks.set(key, { row, roles: new Set(), indexes: new Set() });
    }
    const group = groupedLinks.get(key)!;
    const role = String(row.role_key ?? "").trim();
    const index = String(row.index_identifier ?? "").trim();
    if (role) group.roles.add(role);
    if (index) group.indexes.add(index);
  }

  const pointsByCurve = new Map<string, Array<{
    value: [number, number];
    node: CurveNodeRow;
  }>>();
  for (const { row, roles, indexes } of groupedLinks.values()) {
    const curve = String(row.curve_identifier);
    const baseNodes = [...(baseNodesByCurve.get(curve) ?? [])].sort(
      (left, right) => Number(left._years) - Number(right._years),
    );
    if (!baseNodes.length) continue;
    const effectiveMs = dateValueMs(
      baseNodes[0].valuation_date ?? baseNodes[0].effective_curve_date,
    );
    const maturityMs = dateValueMs(row.instrument_maturity_date);
    if (effectiveMs == null || maturityMs == null || maturityMs < effectiveMs) continue;
    const days = Math.round((maturityMs - effectiveMs) / 86_400_000);
    const years = days / 365;
    const baseValue = interpolateCurveLineValue(baseNodes, years);
    if (baseValue == null) continue;
    const bumpBp = totalCurveBumpBp(days, curveBumps[curve]);
    const curveValue = baseValue + bumpBp / 10_000;
    const instrumentYield = decimalInstrumentYield(row);
    if (instrumentYield == null) continue;
    if (!pointsByCurve.has(curve)) pointsByCurve.set(curve, []);
    const authoritativeSpread = finiteNumber(
      row.yield_curve_spread_bp ?? row.relative_value_bp ?? row.rv_bp,
    );
    pointsByCurve.get(curve)!.push({
      value: [years, instrumentYield],
      node: {
        ...row,
        _marker_kind: "instrument_yield",
        _leg: "Instrument yield",
        _years: years,
        _value: instrumentYield,
        days_to_maturity: days,
        years_to_maturity: years,
        pricing_roles: [...roles].join(", "),
        index_identifiers: [...indexes].join(", "),
        curve_value: curveValue,
        yield_curve_spread_bp: authoritativeSpread
          ?? (instrumentYield - curveValue) * 10_000,
        bump_bp: bumpBp,
      },
    });
  }

  return [...pointsByCurve.entries()].map(([curve, points]) => {
    const color = curveColor.get(curve);
    return {
      id: `curve:${curve}:instrument-yields`,
      name: `${curve} · Instrument yields`,
      type: "scatter",
      symbol: "diamond",
      symbolSize: 8,
      itemStyle: {
        opacity: 0.95,
        borderWidth: 1.5,
        ...(color ? { color, borderColor: color } : {}),
      },
      emphasis: { scale: 1.35 },
      z: 8,
      data: points.sort((left, right) => left.value[0] - right.value[0]),
    };
  });
}

function interpolateCurveLineValue(rows: CurveNodeRow[], years: number): number | null {
  const points = rows
    .map((row) => [finiteNumber(row._years), finiteNumber(row._value)] as const)
    .filter((point): point is readonly [number, number] => point[0] != null && point[1] != null)
    .sort(([left], [right]) => left - right);
  if (!points.length) return null;
  if (years <= points[0][0]) return points[0][1];
  if (years >= points.at(-1)![0]) return points.at(-1)![1];
  for (let index = 0; index < points.length - 1; index += 1) {
    const [leftYears, leftValue] = points[index];
    const [rightYears, rightValue] = points[index + 1];
    if (leftYears <= years && years <= rightYears) {
      const weight = (years - leftYears) / (rightYears - leftYears);
      return leftValue + weight * (rightValue - leftValue);
    }
  }
  return null;
}

function dateValueMs(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = new Date(String(value)).valueOf();
  return Number.isFinite(parsed) ? parsed : null;
}

function decimalInstrumentYield(row: CurveNodeRow): number | null {
  const value = finiteNumber(row.instrument_yield);
  if (value == null) return null;
  const unit = String(row.instrument_yield_unit ?? "decimal").trim().toLowerCase();
  if (unit === "percent" || unit === "percentage") return value / 100;
  if (unit === "basis_points" || unit === "bp" || unit === "bps") return value / 10_000;
  return value;
}

function nodeTooltip(params: unknown, ratePanel: boolean): string {
  const row = chartNode(params);
  if (!row) return "";
  if (row._marker_kind === "instrument_yield") {
    return instrumentYieldTooltip(row, ratePanel);
  }
  const value = finiteNumber(row._value);
  const lines = [
    `<strong>${escapeHtml(String(row.asset_identifier ?? row.key_rate_label ?? "Construction node"))}</strong>`,
    `${escapeHtml(humanize(String(row.instrument_type ?? "construction_node")))} · ${escapeHtml(String(row._leg ?? "Base"))}`,
    `Tenor: ${escapeHtml(String(row.tenor ?? "—"))}`,
    `Pillar: ${escapeHtml(formatDate(row.pillar_date ?? row.maturity_date))}`,
    `Value: ${value == null ? "—" : ratePanel ? formatPercent(value) : `${formatNumber(value)} ${escapeHtml(String(row.plot_unit ?? ""))}`}`,
    `Quote: ${escapeHtml(formatRawQuote(row))}`,
  ];
  if (Math.abs(finiteNumber(row.bump_bp) ?? 0) > 1e-12) {
    lines.push(`Applied bump: ${formatNumber(finiteNumber(row.bump_bp) ?? 0)} bp`);
  }
  return lines.join("<br/>");
}

function instrumentYieldTooltip(row: CurveNodeRow, ratePanel: boolean): string {
  const value = finiteNumber(row._value);
  const curveValue = finiteNumber(row.curve_value);
  const spreadBp = finiteNumber(row.yield_curve_spread_bp);
  const lines = [
    `<strong>${escapeHtml(String(row.asset_name ?? row.asset_identifier ?? "Instrument"))}</strong>`,
    `${escapeHtml(String(row.asset_identifier ?? "—"))} · ${escapeHtml(humanize(String(row.instrument_type ?? "instrument")))}`,
    `Curve: ${escapeHtml(String(row.curve_identifier ?? "—"))}`,
    `Role: ${escapeHtml(String(row.pricing_roles ?? row.role_key ?? "—"))}`,
    `Index: ${escapeHtml(String(row.index_identifiers ?? row.index_identifier ?? "—"))}`,
    `Maturity: ${escapeHtml(formatDate(row.instrument_maturity_date))}`,
    `Instrument yield: ${value == null ? "—" : ratePanel ? formatPercent(value) : formatNumber(value)}`,
    `Yield as of: ${escapeHtml(formatDate(row.instrument_yield_as_of))}`,
    `Source: ${escapeHtml(String(row.instrument_yield_source ?? "—"))}`,
    `Displayed curve: ${curveValue == null ? "—" : ratePanel ? formatPercent(curveValue) : formatNumber(curveValue)}`,
  ];
  const portfolio = String(row.portfolio_name ?? row.portfolio_identifier ?? "").trim();
  if (portfolio) lines.splice(2, 0, `Portfolio: ${escapeHtml(portfolio)}`);
  if (spreadBp != null) {
    lines.push(`Yield − curve: ${formatNumber(spreadBp)} bp`);
  }
  if (Math.abs(finiteNumber(row.bump_bp) ?? 0) > 1e-12) {
    lines.push(`Displayed curve shock: ${formatNumber(finiteNumber(row.bump_bp) ?? 0)} bp`);
  }
  return lines.join("<br/>");
}

function chartNode(params: unknown): CurveNodeRow | null {
  if (!params || typeof params !== "object") return null;
  const data = (params as { data?: unknown }).data;
  if (!data || typeof data !== "object") return null;
  const node = (data as { node?: unknown }).node;
  return node && typeof node === "object" ? node as CurveNodeRow : null;
}


function panelTitle(panel: string): string {
  if (panel === "key_rate") return "Key rates and yields";
  if (panel === "basis_spread") return "Cross-currency basis spread";
  if (panel === "fx_forward_points") return "FX forward points";
  if (panel === "fx_spot") return "FX spot context";
  if (panel === "price") return "Construction prices";
  return humanize(panel);
}

function panelRank(panel: string): number {
  const rank = ["key_rate", "basis_spread", "fx_forward_points", "fx_spot", "price"].indexOf(panel);
  return rank === -1 ? 99 : rank;
}

function finiteNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function optionalString(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return text || null;
}

function formatRawQuote(row: CurveNodeRow): string {
  const quote = finiteNumber(row.quote);
  if (quote == null) return "—";
  return `${formatNumber(quote)} ${String(row.quote_unit ?? "")} (${String(row.quote_type ?? "quote")})`.trim();
}

function formatDate(value: unknown): string {
  if (value == null || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.valueOf()) ? String(value) : date.toISOString().slice(0, 10);
}

function formatYears(value: number): string {
  if (value === 0) return "Spot";
  if (value < 1) return `${Math.round(value * 12)}M`;
  return `${Number(value.toFixed(value < 10 ? 1 : 0))}Y`;
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(Math.abs(value) < 0.01 ? 3 : 2)}%`;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(value);
}

function humanize(value: string): string {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
