import { z } from "zod";

import type { QuickStatistic } from "@/components/quick-analytics";
import { TabularFrameSchema, type TabularFrame } from "@/lib/api/types";

export const CeteRelativeValueResponseSchema = z.object({
  status: z.literal("ready"),
  provider: z.literal("valmer"),
  valuation_date: z.string(),
  curve_effective_date: z.string(),
  curve_identifier: z.string(),
  curve_nodes: TabularFrameSchema,
  cete_relative_value: TabularFrameSchema,
  summary: TabularFrameSchema,
  source_status: TabularFrameSchema,
});

export type CeteRelativeValueResponse = z.infer<typeof CeteRelativeValueResponseSchema>;
export type CeteRelativeValueClass = "cheap" | "rich" | "on_curve" | "unranked";
export type CeteRelativeValueFilter = "all" | CeteRelativeValueClass;

export type CeteRelativeValueRow = {
  assetIdentifier: string;
  series: string;
  name: string;
  maturityDate: string;
  remainingDays: number;
  remainingYears: number;
  sourceYieldPercent: number;
  fttiieFairYieldPercent: number | null;
  fttiieDiscountFactor: number | null;
  relativeValueBp: number | null;
  relativeValue: CeteRelativeValueClass;
  status: string;
};

export type CeteRelativeValueSummary = {
  available: number;
  ranked: number;
  cheap: number;
  rich: number;
  onCurve: number;
  outsideCurve: number;
  largestCheapIdentifier: string;
  largestCheapBp: number | null;
  largestRichIdentifier: string;
  largestRichBp: number | null;
};

export function ceteRelativeValueRows(frame: TabularFrame): CeteRelativeValueRow[] {
  return frame.rows.flatMap((row) => {
    const assetIdentifier = text(row.asset_identifier);
    const remainingDays = numeric(row.remaining_days);
    const remainingYears = numeric(row.remaining_years);
    const sourceYieldPercent = numeric(row.cete_yield_percent ?? row.yield_rate);
    if (
      !assetIdentifier
      || remainingDays == null
      || remainingYears == null
      || sourceYieldPercent == null
    ) {
      return [];
    }
    return [{
      assetIdentifier,
      series: text(row.series),
      name: text(row.name) || assetIdentifier,
      maturityDate: text(row.maturity_date),
      remainingDays,
      remainingYears,
      sourceYieldPercent,
      fttiieFairYieldPercent: numeric(row.fttiie_fair_yield_percent),
      fttiieDiscountFactor: numeric(row.fttiie_discount_factor),
      relativeValueBp: numeric(row.rv_bp),
      relativeValue: relativeValueClass(row.relative_value),
      status: text(row.status),
    }];
  }).sort((left, right) => left.remainingDays - right.remainingDays);
}

export function ceteRelativeValueSummary(frame: TabularFrame): CeteRelativeValueSummary {
  const row = frame.rows[0] ?? {};
  return {
    available: numeric(row.available_cete_count) ?? 0,
    ranked: numeric(row.ranked_cete_count) ?? 0,
    cheap: numeric(row.cheap_count) ?? 0,
    rich: numeric(row.rich_count) ?? 0,
    onCurve: numeric(row.on_curve_count) ?? 0,
    outsideCurve: numeric(row.outside_curve_count) ?? 0,
    largestCheapIdentifier: text(row.largest_cheap_identifier),
    largestCheapBp: numeric(row.largest_cheap_bp),
    largestRichIdentifier: text(row.largest_rich_identifier),
    largestRichBp: numeric(row.largest_rich_bp),
  };
}

export function filterCeteRelativeValueRows(
  rows: CeteRelativeValueRow[],
  filters: {
    search: string;
    classification: CeteRelativeValueFilter;
    minimumAbsoluteBp: number;
    minimumYears?: number;
    maximumYears?: number | null;
  },
): CeteRelativeValueRow[] {
  const query = filters.search.trim().toLocaleLowerCase();
  return rows.filter((row) => {
    const matchesSearch = !query || [row.assetIdentifier, row.series, row.name]
      .some((value) => value.toLocaleLowerCase().includes(query));
    const matchesClassification = filters.classification === "all"
      || row.relativeValue === filters.classification;
    const matchesMagnitude = filters.minimumAbsoluteBp <= 0
      || (row.relativeValueBp != null && Math.abs(row.relativeValueBp) >= filters.minimumAbsoluteBp);
    const matchesMaturity = row.remainingYears >= (filters.minimumYears ?? 0)
      && (filters.maximumYears == null || row.remainingYears <= filters.maximumYears);
    return matchesSearch && matchesClassification && matchesMagnitude && matchesMaturity;
  });
}

export function ceteQuickStatistics(
  summary: CeteRelativeValueSummary,
): QuickStatistic[] {
  return [
    { id: "ranked", label: "Ranked CETES", value: summary.ranked, displayValue: `${summary.ranked} / ${summary.available}` },
    { id: "cheap", label: "Cheap", value: summary.cheap, displayValue: String(summary.cheap), tone: "favorable" },
    { id: "rich", label: "Rich", value: summary.rich, displayValue: String(summary.rich), tone: "adverse" },
    {
      id: "largest-cheap",
      label: summary.largestCheapIdentifier ? `Cheapest · ${summary.largestCheapIdentifier}` : "Cheapest",
      value: summary.largestCheapBp,
      tone: "favorable",
    },
    {
      id: "largest-rich",
      label: summary.largestRichIdentifier ? `Richest · ${summary.largestRichIdentifier}` : "Richest",
      value: summary.largestRichBp,
      tone: "adverse",
    },
    { id: "outside", label: "Outside curve", value: summary.outsideCurve, displayValue: String(summary.outsideCurve), tone: summary.outsideCurve ? "watch" : "neutral" },
  ];
}

function relativeValueClass(value: unknown): CeteRelativeValueClass {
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
