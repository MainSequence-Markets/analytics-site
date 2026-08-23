import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssetActionProvider } from "@/components/data-grid/asset-action-provider";

import { DailyMoversLayout } from "./daily-movers-layout";
import { DailyMoversPage } from "./daily-movers-page";

vi.mock("./daily-movers-table-board", () => ({
  DailyMoversTableBoard: ({
    sections,
  }: {
    sections: Array<{ title: string; buckets: Array<{ title: string; rows: unknown[] }> }>;
  }) => (
    <div data-testid="daily-movers-table-board">
      {sections.map((section) => (
        <section key={section.title}>
          <h3>{section.title}</h3>
          {section.buckets.map((bucket) => (
            <div key={bucket.title}>{bucket.title}: {bucket.rows.length}</div>
          ))}
        </section>
      ))}
    </div>
  ),
}));

vi.mock("@/components/charts/echart", () => ({
  EChart: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/fixed-income-analytics/daily-movers" }),
}));

vi.mock("@/lib/async-resource", () => ({
  useAsyncResource: () => ({
    data: {
      status: "ready",
      columns: [],
      rows: [
        mover("M_BONOS_UP", "M", "Government", "Yield", "Increase", 6),
        mover("BI_CETES_DOWN", "BI", "Government", "Yield", "Decrease", -5),
        mover("IM_BPAG_UP", "IM", "Government", "Spread", "Increase", 4),
        mover("LD_BONDESD_DOWN", "LD", "Government", "Spread", "Decrease", -3),
      ],
      source: {
        context: {
          current_date: "2026-07-16T23:59:59+00:00",
          previous_date: "2026-06-30T23:59:59+00:00",
          compared_instruments: 4,
          increases: 2,
          decreases: 2,
        },
      },
    },
    error: null,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

afterEach(() => cleanup());

describe("DailyMoversPage", () => {
  it("shows the key and renders selected movers in treemap by default", () => {
    renderPage();

    expect(screen.getByRole("note", { name: "Daily Movers key" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Display" })).toBeTruthy();
    expect(screen.getByText("Mover treemap")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Fixed-rate instruments treemap" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Floating-rate instruments treemap" })).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Fixed-rate yield increases treemap" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Metric" })).toBeNull();
  });

  it("switches the same loaded rows into table mode without another page state", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Table" }));

    expect(screen.getByText("Mover board")).toBeTruthy();
    expect(screen.getByTestId("daily-movers-table-board")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Government" })).toBeTruthy();
    expect(screen.getByText("Fixed Rate Up: 1")).toBeTruthy();
    expect(screen.getByText("Fixed Rate Down: 1")).toBeTruthy();
    expect(screen.getByText("Spread Up: 1")).toBeTruthy();
    expect(screen.getByText("Spread Down: 1")).toBeTruthy();
  });
});

function renderPage() {
  return render(
    <AssetActionProvider>
      <DailyMoversLayout><DailyMoversPage /></DailyMoversLayout>
    </AssetActionProvider>,
  );
}

function mover(
  assetIdentifier: string,
  securityType: string,
  marketSegment: "Government" | "Corporate",
  metric: "Yield" | "Spread",
  direction: "Increase" | "Decrease",
  deltaBp: number,
) {
  return {
    asset_identifier: assetIdentifier,
    security_type: securityType,
    issuer: assetIdentifier.split("_")[1],
    series: assetIdentifier.split("_").at(-1),
    name: assetIdentifier,
    market_segment: marketSegment,
    rate_type: metric === "Yield" ? "Fixed" : "Floating",
    metric,
    previous_value: 7,
    current_value: 7 + deltaBp / 100,
    delta_bp: deltaBp,
    delta_percent: deltaBp / 7,
    direction,
    rank_all: 1,
    rank_segment: 1,
    rank_security_type: 1,
  };
}
