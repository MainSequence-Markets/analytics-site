import {
  ColorType,
  createChart,
  LineSeries,
  type LineData,
  type Time,
} from "lightweight-charts";
import { defaultThemeFontStacks } from "@dev-mainsequence/command-center-sdk/theme";
import { getThemeCategoricalPalette } from "@dev-mainsequence/command-center-sdk/theme/data-viz";
import { useEffect, useMemo, useRef } from "react";

import { useCommandCenterTheme } from "@/themes/use-command-center-theme";

export function TimeSeriesChart({
  rows,
  timeKey,
  valueKey,
  seriesKey,
  height = 380,
  showLegend = false,
}: {
  rows: Record<string, unknown>[];
  timeKey: string;
  valueKey: string;
  seriesKey?: string;
  height?: number;
  showLegend?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { dataViz, preset, tokens } = useCommandCenterTheme();
  const colors = useMemo(() => getThemeCategoricalPalette(dataViz, 12), [dataViz]);
  const seriesGroups = useMemo(
    () => buildSeriesGroups(rows, timeKey, valueKey, seriesKey),
    [rows, seriesKey, timeKey, valueKey],
  );
  useEffect(() => {
    if (!ref.current || !seriesGroups.length) return;
    const chart = createChart(ref.current, {
      height,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: tokens["muted-foreground"],
        fontFamily: preset.fonts?.sans ?? defaultThemeFontStacks.sans,
      },
      grid: {
        vertLines: { color: tokens.border },
        horzLines: { color: tokens.border },
      },
      rightPriceScale: {
        borderColor: tokens.border,
        scaleMargins: { top: 0.14, bottom: 0.14 },
      },
      timeScale: { borderColor: tokens.border, timeVisible: true },
    });
    seriesGroups.forEach(({ name, data }, index) => {
      const series = chart.addSeries(LineSeries, {
        color: colors[index % colors.length] ?? tokens.primary,
        lineWidth: 2,
        title: name,
        priceLineVisible: false,
        lastValueVisible: !showLegend,
      });
      series.setData(data);
    });
    const visibleRange = paddedVisibleRange(seriesGroups);
    if (visibleRange) chart.timeScale().setVisibleRange(visibleRange);
    else chart.timeScale().fitContent();
    const observer = new ResizeObserver(([entry]) => chart.applyOptions({ width: entry.contentRect.width }));
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      chart.remove();
    };
  }, [colors, height, preset.fonts?.sans, preset.id, seriesGroups, showLegend, tokens]);
  if (!rows.length) return <div className="empty">No chartable observations.</div>;
  return (
    <div className="time-series-chart">
      {showLegend && (
        <div className="chart-series-legend" aria-label="Chart series">
          {seriesGroups.map(({ name, data }, index) => (
            <div className="chart-series-legend-item" key={name} title={name}>
              <span
                className="chart-series-swatch"
                style={{ backgroundColor: colors[index % colors.length] ?? tokens.primary }}
              />
              <span>{name}</span>
              <strong>{formatChartValue(data.at(-1)?.value)}</strong>
            </div>
          ))}
        </div>
      )}
      <div
        ref={ref}
        className="chart time-series-plot"
        style={{ height }}
        role="img"
        aria-label="Financial time-series chart"
      />
    </div>
  );
}

type ChartSeriesGroup = { name: string; data: LineData<Time>[] };

function buildSeriesGroups(
  rows: Record<string, unknown>[],
  timeKey: string,
  valueKey: string,
  seriesKey?: string,
): ChartSeriesGroup[] {
  const grouped = new Map<string, Map<string, LineData<Time>>>();
  for (const row of rows) {
    const time = normalizeTime(row[timeKey]);
    const value = Number(row[valueKey]);
    if (!time || !Number.isFinite(value)) continue;
    const name = seriesKey ? String(row[seriesKey] ?? "Series") : "Series";
    if (!grouped.has(name)) grouped.set(name, new Map());
    grouped.get(name)!.set(String(time), { time, value });
  }
  return [...grouped.entries()].map(([name, values]) => ({
    name,
    data: [...values.values()].sort((a, b) => String(a.time).localeCompare(String(b.time))),
  }));
}

function paddedVisibleRange(
  groups: ChartSeriesGroup[],
): { from: Time; to: Time } | null {
  const timestamps = groups.flatMap(({ data }) =>
    data.map(({ time }) => new Date(String(time)).valueOf()),
  );
  if (!timestamps.length) return null;
  const minimum = Math.min(...timestamps);
  const maximum = Math.max(...timestamps);
  const day = 86_400_000;
  const padding = Math.max(30 * day, (maximum - minimum) * 0.035);
  return {
    from: new Date(minimum - padding).toISOString().slice(0, 10) as Time,
    to: new Date(maximum + padding).toISOString().slice(0, 10) as Time,
  };
}

function formatChartValue(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(value);
}

function normalizeTime(value: unknown): Time | null {
  if (value == null) return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.valueOf())) return null;
  return date.toISOString().slice(0, 10) as Time;
}
