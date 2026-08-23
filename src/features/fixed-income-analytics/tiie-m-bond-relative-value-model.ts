import { z } from "zod";

import type { QuickStatistic } from "@/components/quick-analytics";
import { TabularFrameSchema, type TabularFrame } from "@/lib/api/types";

export const TiieMBondRelativeValueResponseSchema = z.object({
  status: z.literal("ready"),
  provider: z.literal("valmer"),
  valuation_date: z.string(),
  curve_effective_date: z.string(),
  curve_identifier: z.string(),
  curve_nodes: TabularFrameSchema,
  relative_value: TabularFrameSchema,
  summary: TabularFrameSchema,
  source_status: TabularFrameSchema,
});

export type TiieMBondRelativeValueResponse = z.infer<typeof TiieMBondRelativeValueResponseSchema>;
export type TiieMBondRelativeValueClass = "cheap" | "rich" | "on_curve" | "unranked";
export type TiieMBondRelativeValueFilter = "all" | TiieMBondRelativeValueClass;

export type TiieCurveNode = {
  label: string;
  tenor: string;
  maturityDate: string;
  remainingDays: number;
  remainingYears: number;
  ratePercent: number;
};

export type TiieMBondRelativeValueRow = {
  assetIdentifier: string;
  series: string;
  name: string;
  maturityDate: string;
  remainingDays: number;
  remainingYears: number;
  bondYieldPercent: number;
  tiieRatePercent: number | null;
  spreadBp: number | null;
  relativeValue: TiieMBondRelativeValueClass;
  status: string;
  lowerCurveTenor: string;
  lowerCurveDays: number | null;
  upperCurveTenor: string;
  upperCurveDays: number | null;
  cleanPrice: number | null;
  dirtyPrice: number | null;
  duration: number | null;
  liquidity: number | null;
  valuationDate: string;
};

export type TiieMBondRelativeValueSummary = {
  available: number;
  ranked: number;
  cheap: number;
  rich: number;
  onCurve: number;
  outsideCurve: number;
  averageSpreadBp: number | null;
  cheapestIdentifier: string;
  cheapestSpreadBp: number | null;
  richestIdentifier: string;
  richestSpreadBp: number | null;
  curveDateGapDays: number;
};

export function tiieCurveNodes(frame: TabularFrame): TiieCurveNode[] {
  return frame.rows.flatMap((row) => {
    const remainingDays = numeric(row.days_to_maturity);
    const remainingYears = numeric(row.years_to_maturity);
    const ratePercent = numeric(row.tiie_rate_percent);
    if (remainingDays == null || remainingYears == null || ratePercent == null) return [];
    const tenor = text(row.tenor);
    const identifier = text(row.asset_identifier);
    return [{
      label: tenor || identifier || `Node ${text(row.node_index)}`,
      tenor,
      maturityDate: text(row.maturity_date),
      remainingDays,
      remainingYears,
      ratePercent,
    }];
  }).sort((left, right) => left.remainingDays - right.remainingDays);
}

export function tiieMBondRelativeValueRows(frame: TabularFrame): TiieMBondRelativeValueRow[] {
  return frame.rows.flatMap((row) => {
    const assetIdentifier = text(row.asset_identifier);
    const remainingDays = numeric(row.remaining_days);
    const remainingYears = numeric(row.remaining_years);
    const bondYieldPercent = numeric(row.bond_yield_percent);
    if (!assetIdentifier || remainingDays == null || remainingYears == null || bondYieldPercent == null) {
      return [];
    }
    return [{
      assetIdentifier,
      series: text(row.series),
      name: text(row.name) || assetIdentifier,
      maturityDate: text(row.maturity_date),
      remainingDays,
      remainingYears,
      bondYieldPercent,
      tiieRatePercent: numeric(row.tiie_rate_percent),
      spreadBp: numeric(row.bond_minus_tiie_bp),
      relativeValue: relativeValueClass(row.relative_value),
      status: text(row.status),
      lowerCurveTenor: text(row.lower_curve_tenor),
      lowerCurveDays: numeric(row.lower_curve_days),
      upperCurveTenor: text(row.upper_curve_tenor),
      upperCurveDays: numeric(row.upper_curve_days),
      cleanPrice: numeric(row.clean_price),
      dirtyPrice: numeric(row.dirty_price),
      duration: numeric(row.duration),
      liquidity: numeric(row.liquidity),
      valuationDate: text(row.valuation_date),
    }];
  }).sort((left, right) => left.remainingDays - right.remainingDays);
}

export function tiieMBondRelativeValueSummary(frame: TabularFrame): TiieMBondRelativeValueSummary {
  const row = frame.rows[0] ?? {};
  return {
    available: numeric(row.available_bond_count) ?? 0,
    ranked: numeric(row.ranked_bond_count) ?? 0,
    cheap: numeric(row.cheap_count) ?? 0,
    rich: numeric(row.rich_count) ?? 0,
    onCurve: numeric(row.on_curve_count) ?? 0,
    outsideCurve: numeric(row.outside_curve_count) ?? 0,
    averageSpreadBp: numeric(row.average_spread_bp),
    cheapestIdentifier: text(row.cheapest_identifier),
    cheapestSpreadBp: numeric(row.cheapest_spread_bp),
    richestIdentifier: text(row.richest_identifier),
    richestSpreadBp: numeric(row.richest_spread_bp),
    curveDateGapDays: numeric(row.curve_date_gap_days) ?? 0,
  };
}

export function filterTiieMBondRelativeValueRows(
  rows: TiieMBondRelativeValueRow[],
  filters: {
    search: string;
    classification: TiieMBondRelativeValueFilter;
    minimumAbsoluteBp: number;
    minimumYears?: number;
    maximumYears?: number | null;
  },
): TiieMBondRelativeValueRow[] {
  const query = filters.search.trim().toLocaleLowerCase();
  return rows.filter((row) => {
    const matchesSearch = !query || [row.assetIdentifier, row.series, row.name]
      .some((value) => value.toLocaleLowerCase().includes(query));
    const matchesClassification = filters.classification === "all"
      || row.relativeValue === filters.classification;
    const matchesMagnitude = filters.minimumAbsoluteBp <= 0
      || (row.spreadBp != null && Math.abs(row.spreadBp) >= filters.minimumAbsoluteBp);
    const matchesMaturity = row.remainingYears >= (filters.minimumYears ?? 0)
      && (filters.maximumYears == null || row.remainingYears <= filters.maximumYears);
    return matchesSearch && matchesClassification && matchesMagnitude && matchesMaturity;
  });
}

export function tiieMBondQuickStatistics(
  summary: TiieMBondRelativeValueSummary,
): QuickStatistic[] {
  return [
    { id: "ranked", label: "Ranked M-Bonds", value: summary.ranked, displayValue: `${summary.ranked} / ${summary.available}` },
    { id: "average", label: "Average spread", value: summary.averageSpreadBp },
    { id: "cheap", label: "Cheap", value: summary.cheap, displayValue: String(summary.cheap), tone: "favorable" },
    { id: "rich", label: "Rich", value: summary.rich, displayValue: String(summary.rich), tone: "adverse" },
    {
      id: "cheapest",
      label: summary.cheapestIdentifier ? `Cheapest · ${summary.cheapestIdentifier}` : "Cheapest",
      value: summary.cheapestSpreadBp,
      tone: "favorable",
    },
    {
      id: "richest",
      label: summary.richestIdentifier ? `Richest · ${summary.richestIdentifier}` : "Richest",
      value: summary.richestSpreadBp,
      tone: "adverse",
    },
  ];
}

function relativeValueClass(value: unknown): TiieMBondRelativeValueClass {
  const normalized = text(value);
  if (normalized === "cheap" || normalized === "rich" || normalized === "on_curve") {
    return normalized;
  }
  return "unranked";
}

function text(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function numeric(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
