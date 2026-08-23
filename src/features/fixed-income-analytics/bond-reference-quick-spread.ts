import type {
  QuickMetric,
  QuickPoint,
  QuickSeries,
  QuickSpreadDataSource,
  QuickSpreadRequest,
  QuickSpreadResult,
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
import type { BondComparisonRow } from "./bond-comparison-model";

export type BondReferenceSpreadSelection = {
  subject: QuickSubject;
  comparison: QuickSubject;
  asOf?: string;
};

export const BOND_REFERENCE_SPREAD_WINDOWS: QuickWindow[] = [
  { id: "1m", label: "1M", days: 30 },
  { id: "3m", label: "3M", days: 90 },
  { id: "6m", label: "6M", days: 180 },
  { id: "1y", label: "1Y", days: 365 },
];

export const BOND_REFERENCE_YIELD_METRICS: QuickMetric[] = [
  { id: "yield", label: "Yield", unit: "percent", decimals: 4, favorableDirection: "neutral" },
];

export const BOND_REFERENCE_SPREAD_METRIC: QuickMetric = {
  id: "yield_spread_bp",
  label: "Yield spread",
  unit: "basis-points",
  decimals: 2,
  favorableDirection: "neutral",
};

export const bondReferenceSpreadDataSource: QuickSpreadDataSource = {
  load: loadBondReferenceSpread,
};

export function bondReferenceSpreadSelection(
  row: BondComparisonRow,
): BondReferenceSpreadSelection | null {
  const subjectId = row.assetIdentifier.trim();
  const comparisonId = row.referenceMBondIdentifier.trim();
  if (!subjectId || !comparisonId) return null;
  const subjectLabel = [row.issuer, row.series].filter(Boolean).join(" ") || subjectId;
  return {
    subject: {
      id: subjectId,
      label: subjectLabel,
      description: [row.securityType, row.name].filter(Boolean).join(" · "),
    },
    comparison: {
      id: comparisonId,
      label: row.referenceMBond.trim() || comparisonId,
      description: "Assigned nearest quoted M/BONOS maturity",
    },
    asOf: normalizedDate(row.valuationDate) || undefined,
  };
}

export async function loadBondReferenceSpread(
  request: QuickSpreadRequest,
  signal: AbortSignal,
): Promise<QuickSpreadResult> {
  if (request.metricId !== "yield") {
    throw new Error(`Bond reference spread does not support metric ${request.metricId}.`);
  }
  if (request.comparisonIds.length !== 1) {
    throw new Error("Bond reference spread requires exactly one assigned M-Bond comparison.");
  }
  const comparisonId = request.comparisonIds[0]?.trim() ?? "";
  const subjectId = request.subjectId.trim();
  if (!subjectId || !comparisonId) {
    throw new Error("Bond reference spread requires two non-empty instrument identifiers.");
  }
  const period = historyPeriod(request.windowDays);
  const identifiers = [...new Set([subjectId, comparisonId])];
  const responses = await Promise.all(identifiers.map(async (assetIdentifier) => [
    assetIdentifier,
    await loadYieldHistory({
      assetIdentifier,
      period,
      asOf: request.asOf,
    }, signal),
  ] as const));
  const histories = new Map(responses);
  const subjectHistory = histories.get(subjectId);
  const comparisonHistory = histories.get(comparisonId);
  if (!subjectHistory || !comparisonHistory) {
    throw new Error("The requested Valmer yield histories could not be resolved.");
  }
  const subjectLabel = instrumentLabel(subjectHistory);
  const comparisonLabel = instrumentLabel(comparisonHistory);
  const aligned = alignYieldHistory(subjectHistory, comparisonHistory);
  const availableMarketDates = Math.max(
    historyStatistics(subjectHistory).availableMarketDates,
    historyStatistics(comparisonHistory).availableMarketDates,
    aligned.spread.length,
  );
  const missingObservations = Math.max(availableMarketDates - aligned.spread.length, 0);

  return {
    underlyingSeries: [
      yieldSeries(subjectId, subjectLabel, aligned.subject, "#ec4899"),
      yieldSeries(comparisonId, comparisonLabel, aligned.comparison, "#10b981"),
    ],
    spreadSeries: [{
      id: `${subjectId}-vs-${comparisonId}`,
      label: `${subjectLabel} vs ${comparisonLabel}`,
      color: "#f59e0b",
      points: aligned.spread,
    }],
    statistics: spreadStatistics(aligned.spread),
    formulaLabel: `${subjectLabel} yield - ${comparisonLabel} yield; common Valmer observation dates only.`,
    coverage: {
      observationCount: aligned.spread.length,
      coveragePercent: availableMarketDates
        ? aligned.spread.length / availableMarketDates * 100
        : null,
      missingObservations,
      sourceLabel: "Valmer · yield observations on common dates",
    },
  };
}

async function loadYieldHistory(
  values: {
    assetIdentifier: string;
    period: BondHistoryPeriod;
    asOf?: string;
  },
  signal: AbortSignal,
): Promise<BondHistoryResponse> {
  const payload = await fixedIncomeCorePost<unknown>("/workspace/fixed-income-analytics/bonds/history", {
    asset_identifier: values.assetIdentifier,
    valuation_date: normalizedDate(values.asOf) || null,
    metric: "yield",
    period: values.period,
  }, signal);
  return BondHistoryResponseSchema.parse(payload);
}

function historyPeriod(windowDays: number): BondHistoryPeriod {
  const periods: Record<number, BondHistoryPeriod> = {
    30: "1m",
    90: "3m",
    180: "6m",
    365: "1y",
  };
  const period = periods[windowDays];
  if (!period) throw new Error(`Unsupported bond reference spread window: ${windowDays} days.`);
  return period;
}

function alignYieldHistory(
  subject: BondHistoryResponse,
  comparison: BondHistoryResponse,
): { subject: QuickPoint[]; comparison: QuickPoint[]; spread: QuickPoint[] } {
  const subjectByDate = historyByDate(subject);
  const comparisonByDate = historyByDate(comparison);
  const commonDates = [...subjectByDate.keys()]
    .filter((date) => comparisonByDate.has(date))
    .sort();
  return commonDates.reduce((output, date) => {
    const subjectValue = subjectByDate.get(date);
    const comparisonValue = comparisonByDate.get(date);
    if (subjectValue == null || comparisonValue == null) return output;
    const time = `${date}T00:00:00.000Z`;
    output.subject.push({ time, value: subjectValue });
    output.comparison.push({ time, value: comparisonValue });
    output.spread.push({ time, value: (subjectValue - comparisonValue) * 100 });
    return output;
  }, { subject: [], comparison: [], spread: [] } as {
    subject: QuickPoint[];
    comparison: QuickPoint[];
    spread: QuickPoint[];
  });
}

function historyByDate(response: BondHistoryResponse): Map<string, number> {
  const observations = new Map<string, number>();
  for (const row of response.series.rows) {
    const date = normalizedDate(row.time_index);
    const value = Number(row.value);
    if (date && Number.isFinite(value)) observations.set(date, value);
  }
  return observations;
}

function spreadStatistics(points: QuickPoint[]): QuickStatistic[] {
  const values = points.map((point) => point.value);
  const current = values.at(-1) ?? null;
  const mean = values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : null;
  return [
    { id: "current", label: "Current", value: current, tone: "watch" },
    { id: "mean", label: "Mean", value: mean },
    { id: "minimum", label: "Minimum", value: values.length ? Math.min(...values) : null, tone: "favorable" },
    { id: "maximum", label: "Maximum", value: values.length ? Math.max(...values) : null, tone: "adverse" },
  ];
}

function yieldSeries(
  id: string,
  label: string,
  points: QuickPoint[],
  color: string,
): QuickSeries {
  return { id, label, points, color };
}

function instrumentLabel(response: BondHistoryResponse): string {
  const instrument = response.instrument;
  return [instrument.issuer, instrument.series].filter(Boolean).join(" ")
    || instrument.asset_identifier;
}

function normalizedDate(value: unknown): string {
  const text = value == null ? "" : String(value).trim();
  if (!text) return "";
  const parsed = new Date(text.length === 10 ? `${text}T00:00:00Z` : text);
  return Number.isNaN(parsed.valueOf()) ? "" : parsed.toISOString().slice(0, 10);
}
