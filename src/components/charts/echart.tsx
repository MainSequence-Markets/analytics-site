import * as echarts from "echarts/core";
import { BarChart, HeatmapChart, LineChart, ScatterChart, TreemapChart } from "echarts/charts";
import {
  DataZoomComponent,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";
import type { EChartsCoreOption, EChartsType } from "echarts/core";
import { defaultThemeFontStacks } from "@dev-mainsequence/command-center-sdk/theme";
import {
  getThemeCategoricalPalette,
  getThemeDivergingScale,
} from "@dev-mainsequence/command-center-sdk/theme/data-viz";

import { useCommandCenterTheme } from "@/themes/use-command-center-theme";

echarts.use([
  BarChart,
  DataZoomComponent,
  HeatmapChart,
  LineChart,
  ScatterChart,
  TreemapChart,
  GraphicComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

export function EChart({
  option,
  height = 360,
  ariaLabel = "Analytical chart",
  onReady,
  onResize,
}: {
  option: EChartsCoreOption;
  height?: number;
  ariaLabel?: string;
  onReady?: (chart: EChartsType) => void | (() => void);
  onResize?: (chart: EChartsType) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const resizeCallbackRef = useRef(onResize);
  const readyCleanupRef = useRef<void | (() => void)>(undefined);
  const { dataViz, preset, tokens } = useCommandCenterTheme();

  useEffect(() => {
    resizeCallbackRef.current = onResize;
  }, [onResize]);

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, undefined, { renderer: "canvas" });
    chartRef.current = chart;
    const observer = new ResizeObserver(() => {
      chart.resize();
      resizeCallbackRef.current?.(chart);
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      readyCleanupRef.current?.();
      readyCleanupRef.current = undefined;
      chartRef.current = null;
      chart.dispose();
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    readyCleanupRef.current?.();
    readyCleanupRef.current = undefined;
    chart.clear();
    chart.setOption({
      backgroundColor: "transparent",
      color: getThemeCategoricalPalette(dataViz, 12),
      textStyle: {
        color: tokens["muted-foreground"],
        fontFamily: preset.fonts?.sans ?? defaultThemeFontStacks.sans,
      },
    });
    chart.setOption(option);
    chart.setOption({
      legend: {
        textStyle: { color: tokens["muted-foreground"] },
        pageTextStyle: { color: tokens["muted-foreground"] },
        pageIconColor: tokens.primary,
        pageIconInactiveColor: tokens.border,
      },
      tooltip: {
        backgroundColor: tokens.popover,
        borderColor: tokens.border,
        borderWidth: 1,
        padding: [9, 11],
        extraCssText: "border-radius: 8px; box-shadow: 0 12px 30px rgba(0,0,0,.28);",
        textStyle: { color: tokens["popover-foreground"] },
      },
      xAxis: {
        axisLabel: { color: tokens["muted-foreground"] },
        axisLine: { lineStyle: { color: tokens.border } },
        axisTick: { lineStyle: { color: tokens.border } },
        splitLine: { lineStyle: { color: tokens["chart-grid"], opacity: 0.14 } },
      },
      yAxis: {
        axisLabel: { color: tokens["muted-foreground"] },
        axisLine: { lineStyle: { color: tokens.border } },
        axisTick: { lineStyle: { color: tokens.border } },
        splitLine: { lineStyle: { color: tokens["chart-grid"], opacity: 0.14 } },
      },
      ...(Object.prototype.hasOwnProperty.call(option, "visualMap")
        ? {
            visualMap: {
              inRange: {
                color: getThemeDivergingScale(dataViz, "positive-negative", 3),
              },
              textStyle: { color: tokens["muted-foreground"] },
            },
          }
        : {}),
    });
    readyCleanupRef.current = onReady?.(chart);
  }, [dataViz, onReady, option, preset.fonts?.sans, preset.id, tokens]);
  return <div ref={ref} className="chart" style={{ height }} role="img" aria-label={ariaLabel} />;
}

export function categoricalBarOption(
  rows: Record<string, unknown>[],
  category: string,
  value: string,
): EChartsCoreOption {
  return {
    tooltip: { trigger: "axis" },
    grid: { left: 55, right: 18, top: 18, bottom: 58 },
    xAxis: {
      type: "category",
      data: rows.map((row) => String(row[category] ?? "missing")),
      axisLabel: { rotate: rows.length > 8 ? 35 : 0 },
    },
    yAxis: { type: "value" },
    series: [
      {
        type: "bar",
        data: rows.map((row) => Number(row[value] ?? 0)),
        itemStyle: { borderRadius: [4, 4, 0, 0] },
      },
    ],
  };
}

export function groupedCategoricalBarOption(
  rows: Record<string, unknown>[],
  category: string,
  series: string,
  value: string,
): EChartsCoreOption {
  const categories = uniqueValues(rows, category);
  const seriesNames = uniqueValues(rows, series);
  const values = new Map(
    rows.map((row) => [
      `${String(row[series] ?? "missing")}\u0000${String(row[category] ?? "missing")}`,
      Number(row[value] ?? 0),
    ]),
  );
  return {
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      valueFormatter: (rawValue: unknown) => formatPercent(Number(rawValue)),
    },
    legend: {
      type: "scroll",
      top: 0,
      left: 0,
      right: 0,
    },
    grid: { left: 64, right: 24, top: 48, bottom: 66, containLabel: true },
    xAxis: {
      type: "category",
      data: categories,
      axisLabel: { interval: 0, rotate: categories.length > 6 ? 28 : 0 },
    },
    yAxis: {
      type: "value",
      axisLabel: { formatter: (rawValue: number) => formatPercent(rawValue) },
    },
    series: seriesNames.map((seriesName) => ({
      name: seriesName,
      type: "bar",
      barMaxWidth: 34,
      emphasis: { focus: "series" },
      data: categories.map(
        (categoryName) => values.get(`${seriesName}\u0000${categoryName}`) ?? 0,
      ),
    })),
  };
}

export function correlationHeatmapOption(rows: Record<string, unknown>[]): EChartsCoreOption {
  const sources = [...new Set(rows.map((row) => String(row.source_portfolio ?? "")))];
  const targets = [...new Set(rows.map((row) => String(row.target_portfolio ?? "")))];
  const data = rows.map((row) => [
    targets.indexOf(String(row.target_portfolio ?? "")),
    sources.indexOf(String(row.source_portfolio ?? "")),
    Number(row.correlation ?? 0),
  ]);
  return {
    tooltip: { position: "top" },
    grid: { left: 100, right: 24, top: 20, bottom: 75 },
    xAxis: { type: "category", data: targets, axisLabel: { rotate: 35 } },
    yAxis: { type: "category", data: sources },
    visualMap: {
      min: -1,
      max: 1,
      calculable: true,
      orient: "horizontal",
      left: "center",
      bottom: 4,
    },
    series: [{ type: "heatmap", data }],
  };
}

function uniqueValues(rows: Record<string, unknown>[], key: string): string[] {
  return [
    ...new Set(
      rows.map((row) => String(row[key] ?? "missing")),
    ),
  ];
}

function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(Math.abs(value) < 0.01 ? 2 : 1)}%`;
}
