import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CeteRelativeValuePage } from "./cete-relative-value-page";

const resourceKeys = vi.hoisted(() => [] as unknown[][]);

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

vi.mock("@/components/charts/curve-key-nodes-chart", () => ({
  CurveKeyNodesChart: ({ instrumentRows }: { instrumentRows: unknown[] }) => (
    <div role="img" aria-label="F-TIIE fair-yield curve">{instrumentRows.length} markers</div>
  ),
}));

vi.mock("@/components/data-grid/frame-grid", () => ({
  FrameGrid: ({ frame, filename }: { frame: { rows: unknown[] }; filename: string }) => (
    <div data-testid={filename}>{frame.rows.length} rows</div>
  ),
}));

vi.mock("@/components/quick-analytics", () => ({
  QuickSpread: ({ underlyingVisualization, spreadVisualization }: {
    underlyingVisualization: React.ReactNode;
    spreadVisualization: React.ReactNode;
  }) => <div>{underlyingVisualization}{spreadVisualization}</div>,
}));

vi.mock("@/themes/use-command-center-theme", () => ({
  useCommandCenterTheme: () => ({
    tokens: {
      success: "#22c55e",
      negative: "#ef4444",
      primary: "#60a5fa",
      background: "#020617",
      "muted-foreground": "#94a3b8",
    },
  }),
}));

afterEach(() => {
  cleanup();
  resourceKeys.length = 0;
});

describe("CeteRelativeValuePage", () => {
  it("uses latest available by default and exposes the CETE universe before detail panels", () => {
    render(<CeteRelativeValuePage />);

    expect(screen.getByRole("button", { name: "Latest available" }).getAttribute("data-active")).toBe("true");
    expect(resourceKeys.at(-1)).toEqual(["fixed-income-analytics", "cete-relative-value", "latest"]);
    expect(screen.getByText("Latest available snapshot")).toBeTruthy();
    expect(screen.getByText("CETES · latest available")).toBeTruthy();
    expect(screen.getByTestId("cete-universe.csv").textContent).toBe("2 rows");
  });

  it("loads a historical snapshot only after a specific date is applied", () => {
    render(<CeteRelativeValuePage />);

    fireEvent.change(screen.getByLabelText("Specific historical date"), {
      target: { value: "2026-06-30" },
    });
    expect(resourceKeys.at(-1)).toEqual(["fixed-income-analytics", "cete-relative-value", "latest"]);

    fireEvent.click(screen.getByRole("button", { name: "Load date" }));
    expect(resourceKeys.at(-1)).toEqual(["fixed-income-analytics", "cete-relative-value", "2026-06-30"]);
    expect(screen.getByRole("button", { name: "Latest available" }).getAttribute("data-active")).toBe("false");
  });
});

const response = {
  status: "ready",
  provider: "valmer",
  valuation_date: "2026-07-17",
  curve_effective_date: "2026-07-17",
  curve_identifier: "VALMER_TIIE_OVERNIGHT",
  curve_nodes: frame([{
    days_to_maturity: 600,
    years_to_maturity: 1.64,
    plot_panel: "key_rate",
    plot_value: 0.081,
    plot_unit: "decimal",
    fttiie_fair_yield_percent: 8.1,
    valuation_date: "2026-07-17",
  }]),
  cete_relative_value: frame([
    cete("BI_CETES_260730", 12, 7.2, 4.0, "cheap"),
    cete("BI_CETES_261231", 166, 7.5, -3.0, "rich"),
  ]),
  summary: frame([{
    available_cete_count: 2,
    ranked_cete_count: 2,
    cheap_count: 1,
    rich_count: 1,
    on_curve_count: 0,
    outside_curve_count: 0,
    largest_cheap_identifier: "BI_CETES_260730",
    largest_cheap_bp: 4,
    largest_rich_identifier: "BI_CETES_261231",
    largest_rich_bp: -3,
  }]),
  source_status: frame([]),
};

function cete(
  assetIdentifier: string,
  remainingDays: number,
  yieldRate: number,
  relativeValueBp: number,
  relativeValue: string,
) {
  return {
    asset_identifier: assetIdentifier,
    series: assetIdentifier.split("_").at(-1),
    name: assetIdentifier,
    maturity_date: "2026-12-31",
    remaining_days: remainingDays,
    remaining_years: remainingDays / 365,
    cete_yield_percent: yieldRate,
    fttiie_fair_yield_percent: yieldRate - relativeValueBp / 100,
    fttiie_discount_factor: 0.98,
    rv_bp: relativeValueBp,
    relative_value: relativeValue,
    status: "ranked",
    clean_price: 99,
    liquidity: 1,
  };
}

function frame(rows: Array<Record<string, unknown>>) {
  return {
    status: "ready",
    columns: Object.keys(rows[0] ?? {}),
    rows,
  };
}
