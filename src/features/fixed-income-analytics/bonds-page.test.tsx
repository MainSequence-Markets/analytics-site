import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssetActionProvider } from "@/components/data-grid/asset-action-provider";

import { BondsPage } from "./bonds-page";

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/components/charts/echart", () => ({
  EChart: ({ ariaLabel }: { ariaLabel: string }) => <div data-testid="bond-history-chart" role="img" aria-label={ariaLabel} />,
}));

vi.mock("@/lib/async-resource", () => ({
  useAsyncResource: ({ key }: { key: unknown[] }) => ({
    data: resourceData(key),
    error: null,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

afterEach(() => cleanup());

describe("BondsPage", () => {
  it("renders cascading controls, bond fields, and instrument actions", () => {
    render(<AssetActionProvider><BondsPage /></AssetActionProvider>);

    expect(screen.getByRole("heading", { name: "Bonds" })).toBeTruthy();
    expect(screen.getByLabelText("Market data provider")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("Security type")).toHaveProperty("value", "M");
    expect(screen.getByText("M_BONOS_280302")).toBeTruthy();
    expect(screen.getByText("8.1000%")).toBeTruthy();
    expect(screen.getByText("0.2500%")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Open actions for M_BONOS_280302" })).toHaveLength(2);
    expect(screen.getByText("1–20 of 20")).toBeTruthy();
  });

  it("opens observed yield history with bounded period controls and no metric switch", () => {
    render(<AssetActionProvider><BondsPage /></AssetActionProvider>);

    fireEvent.click(screen.getByRole("button", { name: "View quote history for M_BONOS_280302" }));

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Quick analytics metric" })).toBeNull();
    expect(screen.getByRole("group", { name: "Quick analytics window" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "3M" }).getAttribute("data-active")).toBe("true");
    expect(screen.queryByRole("button", { name: "All" })).toBeNull();
    expect(screen.getByTestId("bond-history-chart")).toBeTruthy();
    expect(screen.getByText("2 observations")).toBeTruthy();
    expect(screen.getByText("100.00% coverage")).toBeTruthy();
  });
});

function resourceData(key: unknown[]) {
  if (key[1] === "bond-filters") {
    return {
      providers: ["valmer"],
      valuation_dates: ["2026-07-16"],
      selected_valuation_date: "2026-07-16",
      security_types: ["M"],
      issuers: ["BONOS"],
      series: ["280302"],
      instrument_count: 20,
    };
  }
  if (key[1] === "bond-history") {
    return {
      status: "ready",
      instrument: { asset_identifier: "M_BONOS_280302", security_type: "M", issuer: "BONOS", series: "280302", name: "Federal Government Development Bond" },
      metric: "yield",
      period: "3m",
      series: { status: "ready", columns: ["time_index", "value"], rows: [{ time_index: "2026-06-30", value: 8.0 }, { time_index: "2026-07-16", value: 8.1 }] },
      statistics: { status: "ready", columns: [], rows: [{ current: 8.1, mean: 8.05, minimum: 8.0, maximum: 8.1, observation_count: 2, available_market_dates: 2, missing_observations: 0, coverage_pct: 100 }] },
      source_status: { status: "ready", columns: [], rows: [] },
    };
  }
  return {
    status: "ready",
    columns: [],
    rows: [{
      asset_uid: "asset-1",
      asset_identifier: "M_BONOS_280302",
      security_type: "M",
      issuer: "BONOS",
      series: "280302",
      name: "Federal Government Development Bond",
      rating: "AAA(mex)",
      rating_agency: "Fitch",
      spread: 0.25,
      yield_rate: 8.1,
      clean_price: 99.5,
      dirty_price: 100.2,
      duration: 1.8,
      maturity_date: "2028-03-02",
      liquidity: 0.9,
    }],
    source: { context: { page: 1, page_size: 25, total_rows: 20, total_pages: 1, valuation_date: "2026-07-16" } },
  };
}
