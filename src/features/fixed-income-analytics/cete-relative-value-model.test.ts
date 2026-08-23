import { describe, expect, it } from "vitest";

import type { TabularFrame } from "@/lib/api/types";

import {
  ceteQuickStatistics,
  ceteRelativeValueRows,
  ceteRelativeValueSummary,
  filterCeteRelativeValueRows,
} from "./cete-relative-value-model";

function frame(rows: Record<string, unknown>[]): TabularFrame {
  return {
    status: "ready",
    columns: rows.length ? Object.keys(rows[0]) : [],
    rows,
  };
}

describe("CETE relative-value model", () => {
  it("normalizes observed CETE and F-TIIE fair yields without confusing percent and basis-point units", () => {
    const rows = ceteRelativeValueRows(frame([
      { asset_identifier: "BI_260101", series: "260101", maturity_date: "2026-01-01", remaining_days: 92, remaining_years: 0.252, cete_yield_percent: 8.7, fttiie_fair_yield_percent: 8.6, fttiie_discount_factor: 0.9785, rv_bp: 10, relative_value: "cheap", status: "ranked" },
    ]));

    expect(rows[0]).toMatchObject({ sourceYieldPercent: 8.7, fttiieFairYieldPercent: 8.6, fttiieDiscountFactor: 0.9785, relativeValueBp: 10, relativeValue: "cheap" });
  });

  it("filters locally and derives Quick Spread statistics from the summary frame", () => {
    const rows = ceteRelativeValueRows(frame([
      { asset_identifier: "BI_CHEAP", series: "C1", remaining_days: 90, remaining_years: 0.25, cete_yield_percent: 8.8, fttiie_fair_yield_percent: 8.675, rv_bp: 12.5, relative_value: "cheap", status: "ranked" },
      { asset_identifier: "BI_RICH", series: "R1", remaining_days: 180, remaining_years: 0.5, cete_yield_percent: 8.4, fttiie_fair_yield_percent: 8.475, rv_bp: -7.5, relative_value: "rich", status: "ranked" },
    ]));
    const selected = filterCeteRelativeValueRows(rows, {
      search: "cheap",
      classification: "cheap",
      minimumAbsoluteBp: 10,
      minimumYears: 0.2,
      maximumYears: 0.3,
    });
    const summary = ceteRelativeValueSummary(frame([{
      available_cete_count: 2,
      ranked_cete_count: 2,
      cheap_count: 1,
      rich_count: 1,
      on_curve_count: 0,
      outside_curve_count: 0,
      largest_cheap_identifier: "BI_CHEAP",
      largest_cheap_bp: 12.5,
      largest_rich_identifier: "BI_RICH",
      largest_rich_bp: -7.5,
    }]));

    expect(selected.map((row) => row.assetIdentifier)).toEqual(["BI_CHEAP"]);
    expect(ceteQuickStatistics(summary)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "largest-cheap", value: 12.5 }),
      expect.objectContaining({ id: "largest-rich", value: -7.5 }),
    ]));
  });
});
