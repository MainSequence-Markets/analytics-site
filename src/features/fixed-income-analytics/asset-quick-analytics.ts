import type {
  QuickChangeColumn,
  QuickChangeRow,
  QuickCoverage,
  QuickMetric,
  QuickSeries,
  QuickStatistic,
  QuickSubject,
  QuickWindow,
} from "@/components/quick-analytics";
import { fixedIncomeCorePost } from "./providers/current-market-data-adapter";

import {
  BondHistoryResponseSchema,
  historyStatistics,
  type BondHistoryPeriod,
  type BondHistoryResponse,
} from "./bonds-model";

export type BoundedAssetHistoryPeriod = Exclude<BondHistoryPeriod, "all">;

export const ASSET_HISTORY_WINDOWS: Array<QuickWindow & { id: BoundedAssetHistoryPeriod }> = [
  { id: "1m", label: "1M", days: 30 },
  { id: "3m", label: "3M", days: 90 },
  { id: "6m", label: "6M", days: 180 },
  { id: "1y", label: "1Y", days: 365 },
];

export const ASSET_HISTORY_METRICS: QuickMetric[] = [
  { id: "yield", label: "Yield", unit: "percent", decimals: 4, favorableDirection: "lower" },
];

export async function loadAssetHistory(
  values: {
    assetIdentifier: string;
    period: BoundedAssetHistoryPeriod;
  },
  signal: AbortSignal,
): Promise<BondHistoryResponse> {
  const payload = await fixedIncomeCorePost<unknown>("/workspace/fixed-income-analytics/bonds/history", {
    asset_identifier: values.assetIdentifier,
    valuation_date: null,
    metric: "yield",
    period: values.period,
  }, signal);
  return BondHistoryResponseSchema.parse(payload);
}

export function assetHistorySubject(
  assetIdentifier: string,
  response?: BondHistoryResponse,
): QuickSubject {
  const instrument = response?.instrument;
  const description = [
    instrument?.security_type,
    instrument?.issuer,
    instrument?.series,
    instrument?.name,
  ].filter(Boolean).join(" · ");
  return {
    id: assetIdentifier,
    label: assetIdentifier,
    description: description || "Valmer market history",
  };
}

export function assetHistorySeries(response?: BondHistoryResponse): QuickSeries[] {
  if (!response) return [];
  return [{
    id: "valmer",
    label: "Valmer",
    points: historyPoints(response),
  }];
}

export function assetHistoryStatistics(response?: BondHistoryResponse): QuickStatistic[] {
  const statistics = historyStatistics(response);
  return [
    { id: "current", label: "Current", value: statistics.current },
    { id: "mean", label: "Mean", value: statistics.mean },
    { id: "minimum", label: "Minimum", value: statistics.minimum, tone: "favorable" },
    { id: "maximum", label: "Maximum", value: statistics.maximum, tone: "adverse" },
  ];
}

export function assetHistoryCoverage(response?: BondHistoryResponse): QuickCoverage {
  const statistics = historyStatistics(response);
  return {
    observationCount: statistics.observationCount,
    coveragePercent: statistics.coveragePct,
    missingObservations: statistics.missingObservations,
    sourceLabel: "Valmer · observed yield in percentage points",
  };
}

export function assetChangeColumns(): QuickChangeColumn[] {
  const selected = ASSET_HISTORY_METRICS[0];
  return [{
    id: "change_bp",
    label: `${selected.label} change`,
    metric: {
      ...selected,
      id: "change_bp",
      unit: "basis-points",
      decimals: 2,
    },
  }];
}

export function assetChangeRows(response?: BondHistoryResponse): QuickChangeRow[] {
  const points = historyPoints(response);
  const latest = points.at(-1);
  if (!latest) return [];
  const latestTime = Date.parse(latest.time);
  return [
    { id: "1d", label: "1D", days: 1 },
    { id: "7d", label: "7D", days: 7 },
    { id: "30d", label: "30D", days: 30 },
    { id: "90d", label: "90D", days: 90 },
  ].map((horizon) => {
    const targetTime = latestTime - horizon.days * 86_400_000;
    const comparison = [...points].reverse().find((point) => Date.parse(point.time) <= targetTime);
    return {
      ...horizon,
      comparisonTime: comparison?.time ?? new Date(targetTime).toISOString(),
      values: {
        change_bp: comparison ? (latest.value - comparison.value) * 100 : null,
      },
    };
  });
}

function historyPoints(response?: BondHistoryResponse): Array<{ time: string; value: number }> {
  return (response?.series.rows ?? []).flatMap((row) => {
    const time = row.time_index == null ? "" : String(row.time_index);
    const value = Number(row.value);
    return time && Number.isFinite(value) ? [{ time, value }] : [];
  }).sort((left, right) => Date.parse(left.time) - Date.parse(right.time));
}
