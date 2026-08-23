import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssetActionProvider } from "@/components/data-grid/asset-action-provider";

import { MexicoUSSpreadPage } from "./mexico-us-spread-page";

const resourceKeys = vi.hoisted(() => [] as unknown[][]);

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/async-resource", () => ({
  useAsyncResource: ({ key }: { key: unknown[] }) => {
    resourceKeys.push(key);
    return {
      data: response,
      error: null,
      isLoading: false,
      isFetching: false,
      refetch: vi.fn(),
    };
  },
}));

vi.mock("@/components/charts/echart", () => ({
  EChart: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));

vi.mock("@/components/data-grid/frame-grid", () => ({
  FrameGrid: ({ frame, filename }: { frame: { rows: unknown[] }; filename: string }) => (
    <div data-testid={filename}>{frame.rows.length} rows</div>
  ),
}));

afterEach(() => {
  cleanup();
  resourceKeys.length = 0;
});

describe("MexicoUSSpreadPage", () => {
  it("renders the cross-market table, signals, charts, and policy snapshot", () => {
    render(<AssetActionProvider><MexicoUSSpreadPage /></AssetActionProvider>);

    expect(screen.getByRole("heading", { name: "Mexico-US Spread" })).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText("280302")).toBeTruthy();
    expect(screen.getAllByText("308.00 bp").length).toBeGreaterThan(0);
    expect(screen.getByText("Long M-Bond / short Treasury")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Mexico-US benchmark spread history" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "M-Bond and U.S. Treasury yield history" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Banxico and Federal Reserve policy-rate history" })).toBeTruthy();
    expect(screen.getByText("375.00 bp")).toBeTruthy();
  });

  it("changes the server history window without changing the benchmark rule", () => {
    render(<AssetActionProvider><MexicoUSSpreadPage /></AssetActionProvider>);

    fireEvent.click(screen.getByRole("button", { name: "3Y" }));

    expect(resourceKeys.at(-1)).toEqual(["fixed-income-analytics", "mexico-us-spread", "3y"]);
  });

  it("shows one observed-history grid at a time", () => {
    render(<AssetActionProvider><MexicoUSSpreadPage /></AssetActionProvider>);

    fireEvent.click(screen.getByRole("button", { name: /Observed histories/ }));

    expect(screen.getByRole("tab", { name: "Calculated spreads, 1 rows" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("mexico-us-spread-history.csv")).toBeTruthy();
    expect(screen.queryByTestId("mexico-us-yield-history.csv")).toBeNull();
    expect(screen.queryByTestId("mexico-us-policy-history.csv")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "Policy rates, 1 rows" }));

    expect(screen.getByTestId("mexico-us-policy-history.csv")).toBeTruthy();
    expect(screen.queryByTestId("mexico-us-spread-history.csv")).toBeNull();
  });
});

const response = {
  status: "ready" as const,
  provider: "valmer" as const,
  valuation_date: "2026-07-17",
  window: "1y" as const,
  benchmarks: frame([{
    target_tenor: "2Y",
    target_years: 2,
    m_bond_identifier: "M_BONOS_280302",
    m_bond_series: "280302",
    m_bond_name: "M-Bond 2Y",
    m_bond_maturity_date: "2028-03-02",
    m_bond_remaining_years: 1.63,
    m_bond_tenor_distance_days: 136,
    m_bond_selection_method: "nearest_tenor",
    m_bond_source_date: "2026-07-17T00:00:00Z",
    m_bond_source_yield_percent: 7.28,
    treasury_identifier: "US_TREASURY_CMT_2Y",
    treasury_source_date: "2026-07-16T00:00:00Z",
    treasury_source_yield_percent: 4.16,
    common_date: "2026-07-16T00:00:00Z",
    m_bond_yield_percent: 7.24,
    treasury_yield_percent: 4.16,
    spread_bp: 308,
    status: "ready",
  }]),
  yield_history: frame([{
    time_index: "2026-07-16T00:00:00Z",
    target_tenor: "2Y",
    m_bond_identifier: "M_BONOS_280302",
    treasury_identifier: "US_TREASURY_CMT_2Y",
    m_bond_yield_percent: 7.24,
    treasury_yield_percent: 4.16,
  }]),
  spread_history: frame([{
    time_index: "2026-07-16T00:00:00Z",
    target_tenor: "2Y",
    m_bond_identifier: "M_BONOS_280302",
    treasury_identifier: "US_TREASURY_CMT_2Y",
    spread_bp: 308,
  }]),
  policy_history: frame([{
    time_index: "2026-07-17T00:00:00Z",
    banxico_identifier: "BANXICO_POLICY_TARGET",
    fed_identifier: "FED_FUNDS_TARGET_UPPER",
    banxico_rate_percent: 7.5,
    fed_rate_percent: 3.75,
    policy_differential_bp: 375,
  }]),
  statistics: frame([{
    target_tenor: "2Y",
    formula: "(M-Bond yield - U.S. Treasury yield) x 10,000",
    m_bond_identifier: "M_BONOS_280302",
    treasury_identifier: "US_TREASURY_CMT_2Y",
    status: "ready",
    observation_count: 40,
    current_bp: 308,
    mean_bp: 280,
    std_bp: 15,
    z_score: 1.87,
    target_bp: 280,
    stop_bp: 319.25,
    minimum_bp: 250,
    maximum_bp: 310,
    state: "Wide / entry",
    action: "Long M-Bond / short Treasury",
    conviction: 3,
  }]),
  source_status: frame([{ capability: "U.S. Treasury rates", status: "ready" }]),
};

function frame(rows: Record<string, unknown>[]) {
  return {
    status: "ready" as const,
    columns: Object.keys(rows[0] ?? {}),
    rows,
  };
}
