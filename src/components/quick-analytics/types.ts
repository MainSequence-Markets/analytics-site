export type QuickValueUnit = "number" | "currency" | "percent" | "basis-points";
export type QuickValueTone = "favorable" | "adverse" | "watch" | "neutral";
export type QuickDataStatus = "idle" | "loading" | "ready" | "empty" | "error";

export type QuickSubject = {
  id: string;
  label: string;
  description?: string;
};

export type QuickMetric = {
  id: string;
  label: string;
  unit: QuickValueUnit;
  decimals?: number;
  currency?: string;
  favorableDirection?: "higher" | "lower" | "neutral";
};

export type QuickWindow = {
  id: string;
  label: string;
  days: number;
};

export type QuickPoint = {
  time: string;
  value: number;
};

export type QuickSeries = {
  id: string;
  label: string;
  points: QuickPoint[];
  color?: string;
};

export type QuickStatistic = {
  id: string;
  label: string;
  value: number | null;
  displayValue?: string;
  tone?: QuickValueTone;
};

export type QuickCoverage = {
  observationCount: number;
  coveragePercent?: number | null;
  missingObservations?: number;
  sourceLabel?: string;
};

export type QuickChangeColumn = {
  id: string;
  label: string;
  metric: QuickMetric;
};

export type QuickChangeRow = {
  id: string;
  label: string;
  days: number;
  comparisonTime: string;
  values: Record<string, number | null>;
};

export type QuickHistoryRequest = {
  subjectId: string;
  metricId: string;
  windowDays: number;
  asOf?: string;
};

export type QuickHistoryResult = {
  series: QuickSeries[];
  statistics: QuickStatistic[];
  coverage?: QuickCoverage;
};

export interface QuickHistoryDataSource {
  load(request: QuickHistoryRequest, signal: AbortSignal): Promise<QuickHistoryResult>;
}

export type QuickChangeRequest = {
  subjectId: string;
  metricIds: string[];
  horizonDays: number[];
  asOf?: string;
};

export type QuickChangeResult = {
  columns: QuickChangeColumn[];
  rows: QuickChangeRow[];
};

export interface QuickChangeDataSource {
  load(request: QuickChangeRequest, signal: AbortSignal): Promise<QuickChangeResult>;
}

export type QuickSpreadRequest = {
  subjectId: string;
  comparisonIds: string[];
  metricId: string;
  windowDays: number;
  asOf?: string;
};

export type QuickSpreadResult = {
  underlyingSeries: QuickSeries[];
  spreadSeries: QuickSeries[];
  statistics: QuickStatistic[];
  formulaLabel: string;
  coverage?: QuickCoverage;
};

export interface QuickSpreadDataSource {
  load(request: QuickSpreadRequest, signal: AbortSignal): Promise<QuickSpreadResult>;
}

export const DEFAULT_QUICK_WINDOWS: readonly QuickWindow[] = [
  { id: "30d", label: "30D", days: 30 },
  { id: "90d", label: "90D", days: 90 },
  { id: "180d", label: "180D", days: 180 },
  { id: "365d", label: "1Y", days: 365 },
];

export const DEFAULT_QUICK_WINDOW_DAYS = 90;

export function requireBoundedQuickWindows(windows: readonly QuickWindow[]): readonly QuickWindow[] {
  if (!windows.length) throw new Error("Quick analytics requires at least one bounded window.");
  for (const window of windows) {
    if (!Number.isInteger(window.days) || window.days <= 0) {
      throw new Error(`Quick analytics window ${window.id} must have a finite positive day count.`);
    }
  }
  return windows;
}

export function resolveQuickWindow(
  windows: readonly QuickWindow[],
  selectedId?: string,
): QuickWindow {
  requireBoundedQuickWindows(windows);
  if (selectedId) {
    const selected = windows.find((window) => window.id === selectedId);
    if (!selected) throw new Error(`Unknown quick analytics window: ${selectedId}`);
    return selected;
  }
  return windows.find((window) => window.days === DEFAULT_QUICK_WINDOW_DAYS) ?? windows[0];
}

export function formatQuickValue(
  value: number | null,
  metric: QuickMetric,
  signed = false,
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const decimals = metric.decimals ?? defaultDecimals(metric.unit);
  const sign = signed && value > 0 ? "+" : "";
  if (metric.unit === "currency") {
    return `${sign}${new Intl.NumberFormat("en", {
      style: "currency",
      currency: metric.currency ?? "USD",
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(value)}`;
  }
  const formatted = new Intl.NumberFormat("en", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  if (metric.unit === "percent") return `${sign}${formatted}%`;
  if (metric.unit === "basis-points") return `${sign}${formatted} bp`;
  return `${sign}${formatted}`;
}

export function quickChangeTone(value: number | null, metric: QuickMetric): QuickValueTone {
  if (value == null || value === 0 || metric.favorableDirection === "neutral") return "neutral";
  const favorable = metric.favorableDirection === "lower" ? value < 0 : value > 0;
  return favorable ? "favorable" : "adverse";
}

export function boundSeriesToWindow(
  series: readonly QuickSeries[],
  window: QuickWindow,
): QuickSeries[] {
  requireBoundedQuickWindows([window]);
  const timestamps = series.flatMap((item) => item.points.map((point) => Date.parse(point.time)))
    .filter(Number.isFinite);
  if (!timestamps.length) return series.map((item) => ({ ...item, points: [] }));
  const latest = Math.max(...timestamps);
  const minimum = latest - window.days * 86_400_000;
  return series.map((item) => ({
    ...item,
    points: item.points.filter((point) => {
      const timestamp = Date.parse(point.time);
      return Number.isFinite(timestamp) && timestamp >= minimum && timestamp <= latest;
    }),
  }));
}

function defaultDecimals(unit: QuickValueUnit): number {
  if (unit === "basis-points") return 2;
  if (unit === "percent") return 4;
  if (unit === "currency") return 2;
  return 4;
}
