import { describe, expect, it } from "vitest";

import type { TabularFrame } from "@/lib/api/types";

import {
  filterTiieMBondRelativeValueRows,
  tiieCurveNodes,
  tiieMBondQuickStatistics,
  tiieMBondRelativeValueRows,
  tiieMBondRelativeValueSummary,
} from "./tiie-m-bond-relative-value-model";

function frame(rows: Record<string, unknown>[]): TabularFrame {
  return {
    status: "ready",
    columns: rows.length ? Object.keys(rows[0]) : [],
    rows,
  };
}

describe("TIIE vs M-Bond relative-value model", () => {
  it("keeps TIIE rates, bond yields, and basis-point spreads in distinct units", () => {
    const nodes = tiieCurveNodes(frame([
      { node_index: 1, tenor: "2Y", days_to_maturity: 730, years_to_maturity: 2, tiie_rate_percent: 6.95 },
      { node_index: 0, tenor: "1Y", days_to_maturity: 365, years_to_maturity: 1, tiie_rate_percent: 6.8905 },
    ]));
    const rows = tiieMBondRelativeValueRows(frame([
      {
        asset_identifier: "M_BONOS_270101",
        series: "270101",
        maturity_date: "2027-07-18",
        remaining_days: 365,
        remaining_years: 1,
        bond_yield_percent: 7.28,
        tiie_rate_percent: 6.8905,
        bond_minus_tiie_bp: 38.95,
        relative_value: "cheap",
        status: "ranked",
        lower_curve_tenor: "9M",
        lower_curve_days: 270,
        upper_curve_tenor: "13M",
        upper_curve_days: 390,
        clean_price: 98.75,
        dirty_price: 100.125,
        duration: 0.91,
        liquidity: 2,
        valuation_date: "2026-07-18",
      },
    ]));

    expect(nodes.map((node) => node.label)).toEqual(["1Y", "2Y"]);
    expect(rows[0]).toMatchObject({
      bondYieldPercent: 7.28,
      tiieRatePercent: 6.8905,
      spreadBp: 38.95,
      relativeValue: "cheap",
      lowerCurveTenor: "9M",
      upperCurveTenor: "13M",
      cleanPrice: 98.75,
      dirtyPrice: 100.125,
      duration: 0.91,
      liquidity: 2,
      valuationDate: "2026-07-18",
    });
  });

  it("filters locally and builds the Quick Spread statistics", () => {
    const rows = tiieMBondRelativeValueRows(frame([
      { asset_identifier: "M_CHEAP", series: "C1", remaining_days: 730, remaining_years: 2, bond_yield_percent: 7.2, bond_minus_tiie_bp: 25, relative_value: "cheap", status: "ranked" },
      { asset_identifier: "M_RICH", series: "R1", remaining_days: 1_825, remaining_years: 5, bond_yield_percent: 6.8, bond_minus_tiie_bp: -15, relative_value: "rich", status: "ranked" },
    ]));
    const selected = filterTiieMBondRelativeValueRows(rows, {
      search: "cheap",
      classification: "cheap",
      minimumAbsoluteBp: 20,
      minimumYears: 1,
      maximumYears: 3,
    });
    const summary = tiieMBondRelativeValueSummary(frame([{
      available_bond_count: 2,
      ranked_bond_count: 2,
      cheap_count: 1,
      rich_count: 1,
      on_curve_count: 0,
      outside_curve_count: 0,
      average_spread_bp: 5,
      cheapest_identifier: "M_CHEAP",
      cheapest_spread_bp: 25,
      richest_identifier: "M_RICH",
      richest_spread_bp: -15,
      curve_date_gap_days: 0,
    }]));

    expect(selected.map((row) => row.assetIdentifier)).toEqual(["M_CHEAP"]);
    expect(tiieMBondQuickStatistics(summary)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "average", value: 5 }),
      expect.objectContaining({ id: "cheapest", value: 25 }),
      expect.objectContaining({ id: "richest", value: -15 }),
    ]));
  });
});
