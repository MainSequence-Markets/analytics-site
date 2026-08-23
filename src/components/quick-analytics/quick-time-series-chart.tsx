import type { EChartsCoreOption } from "echarts/core";

import { EChart } from "@/components/charts/echart";

import styles from "./quick-analytics.module.css";
import {
  boundSeriesToWindow,
  formatQuickValue,
  type QuickMetric,
  type QuickSeries,
  type QuickWindow,
} from "./types";

export function QuickTimeSeriesChart({
  series,
  metric,
  window,
  height = 300,
  ariaLabel,
}: {
  series: readonly QuickSeries[];
  metric: QuickMetric;
  window: QuickWindow;
  height?: number;
  ariaLabel: string;
}) {
  const boundedSeries = boundSeriesToWindow(series, window);
  const points = boundedSeries.reduce((count, item) => count + item.points.length, 0);
  if (!points) return <div className={styles.state}>No observations are available in this bounded window.</div>;
  return (
    <div className={styles.chartFrame}>
      <EChart
        option={quickTimeSeriesOption(boundedSeries, metric)}
        height={height}
        ariaLabel={ariaLabel}
      />
    </div>
  );
}

export function quickTimeSeriesOption(
  series: readonly QuickSeries[],
  metric: QuickMetric,
): EChartsCoreOption {
  return {
    animation: false,
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "line" },
      valueFormatter: (value: unknown) => formatQuickValue(Number(value), metric),
    },
    legend: series.length > 1 ? { type: "scroll", top: 2, left: 8, right: 8 } : undefined,
    grid: { left: 68, right: 24, top: series.length > 1 ? 45 : 18, bottom: 50, containLabel: true },
    xAxis: { type: "time", boundaryGap: false, axisLabel: { hideOverlap: true } },
    yAxis: {
      type: "value",
      scale: true,
      name: axisLabel(metric),
      axisLabel: { formatter: (value: number) => formatQuickValue(value, { ...metric, decimals: Math.min(metric.decimals ?? 2, 2) }) },
    },
    dataZoom: [{ type: "inside", filterMode: "none" }],
    series: series.map((item) => ({
      name: item.label,
      type: "line",
      showSymbol: false,
      symbol: "circle",
      lineStyle: { width: 1.8, color: item.color },
      itemStyle: item.color ? { color: item.color } : undefined,
      emphasis: { focus: "series" },
      data: item.points.map((point) => [point.time, point.value]),
    })),
  };
}

function axisLabel(metric: QuickMetric): string {
  if (metric.unit === "basis-points") return `${metric.label} (bp)`;
  if (metric.unit === "percent") return `${metric.label} (%)`;
  if (metric.unit === "currency") return `${metric.label} (${metric.currency ?? "USD"})`;
  return metric.label;
}
