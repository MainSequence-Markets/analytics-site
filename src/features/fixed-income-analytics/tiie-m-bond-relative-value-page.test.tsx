import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TiieMBondRelativeValuePage } from "./tiie-m-bond-relative-value-page";

vi.mock("@/components/charts/echart", () => ({
  EChart: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));

vi.mock("@/lib/async-resource", () => ({
  useAsyncResource: () => ({
    data: response,
    error: null,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

afterEach(() => cleanup());

describe("TiieMBondRelativeValuePage", () => {
  it("renders the exact shell name, current curve comparison, and server spread fields", () => {
    render(<TiieMBondRelativeValuePage />);

    expect(screen.getByRole("heading", { name: "TIIE vs M-Bond Relative Value" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Current M-Bond universe vs TIIE swap curve" })).toBeTruthy();
    expect(screen.getByText("Valmer Jul 17, 2026 · TIIE curve Jul 17, 2026")).toBeTruthy();
    expect(screen.getByRole("img", { name: "M-Bond yields against the TIIE swap curve" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "M-Bond minus TIIE relative-value ranking" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Quick analytics window" })).toBeNull();
    expect(screen.getAllByText("38.95", { exact: false }).length).toBeGreaterThan(0);
    expect(screen.getByText("M-Bond relative-value table")).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText("Cheap to TIIE")).toBeTruthy();
  });

  it("applies display-only classification filtering", () => {
    render(<TiieMBondRelativeValuePage />);

    fireEvent.click(screen.getByRole("button", { name: "Rich" }));

    expect(screen.getByText("1 / 2 M-Bonds")).toBeTruthy();
  });
});

const response = {
  status: "ready" as const,
  provider: "valmer" as const,
  valuation_date: "2026-07-17",
  curve_effective_date: "2026-07-17",
  curve_identifier: "VALMER_TIIE_OVERNIGHT",
  curve_nodes: frame([
    { tenor: "1Y", days_to_maturity: 365, years_to_maturity: 1, tiie_rate_percent: 6.8905 },
    { tenor: "5Y", days_to_maturity: 1_825, years_to_maturity: 5, tiie_rate_percent: 7.4 },
  ]),
  relative_value: frame([
    {
      asset_identifier: "M_CHEAP",
      series: "270101",
      name: "M-Bond Cheap",
      maturity_date: "2027-07-17",
      remaining_days: 365,
      remaining_years: 1,
      bond_yield_percent: 7.28,
      tiie_rate_percent: 6.8905,
      bond_minus_tiie_bp: 38.95,
      relative_value: "cheap",
      status: "ranked",
      lower_curve_tenor: "1Y",
      lower_curve_days: 365,
      upper_curve_tenor: "1Y",
      upper_curve_days: 365,
      clean_price: 99,
      dirty_price: 100,
      duration: 0.9,
      liquidity: 1,
      valuation_date: "2026-07-17",
    },
    {
      asset_identifier: "M_RICH",
      series: "310101",
      name: "M-Bond Rich",
      maturity_date: "2031-07-17",
      remaining_days: 1_825,
      remaining_years: 5,
      bond_yield_percent: 7.25,
      tiie_rate_percent: 7.4,
      bond_minus_tiie_bp: -15,
      relative_value: "rich",
      status: "ranked",
      lower_curve_tenor: "5Y",
      lower_curve_days: 1_825,
      upper_curve_tenor: "5Y",
      upper_curve_days: 1_825,
      clean_price: 101,
      dirty_price: 102,
      duration: 4.1,
      liquidity: 2,
      valuation_date: "2026-07-17",
    },
  ]),
  summary: frame([{
    available_bond_count: 2,
    ranked_bond_count: 2,
    cheap_count: 1,
    rich_count: 1,
    on_curve_count: 0,
    outside_curve_count: 0,
    average_spread_bp: 11.975,
    cheapest_identifier: "M_CHEAP",
    cheapest_spread_bp: 38.95,
    richest_identifier: "M_RICH",
    richest_spread_bp: -15,
    curve_date_gap_days: 0,
  }]),
  source_status: frame([
    { capability: "M-Bond snapshot", status: "ready" },
    { capability: "TIIE swap curve", status: "ready" },
  ]),
};

function frame(rows: Record<string, unknown>[]) {
  return {
    status: "ready" as const,
    columns: rows.length ? Object.keys(rows[0]) : [],
    rows,
  };
}
