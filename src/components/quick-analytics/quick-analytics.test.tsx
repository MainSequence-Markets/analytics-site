import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QuickAnalyticsDialog } from "./quick-analytics-dialog";
import { QuickChange } from "./quick-change";
import { QuickHistory } from "./quick-history";
import { QuickSpread } from "./quick-spread";
import type { QuickMetric, QuickSeries } from "./types";

vi.mock("@/components/charts/echart", () => ({
  EChart: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));

afterEach(() => cleanup());

const yieldMetric: QuickMetric = {
  id: "yield",
  label: "Yield",
  unit: "percent",
  decimals: 4,
  favorableDirection: "lower",
};
const volatilityMetric: QuickMetric = {
  id: "volatility",
  label: "Implied volatility",
  unit: "percent",
  decimals: 2,
  favorableDirection: "neutral",
};
const series: QuickSeries[] = [{
  id: "primary",
  label: "Primary",
  points: [
    { time: "2026-05-01", value: 9.1 },
    { time: "2026-07-18", value: 9.3 },
  ],
}];

describe("quick analytics components", () => {
  it("renders Quick Change with bounded horizons and metric-aware direction", () => {
    render(
      <QuickChange
        subject={{ id: "equity", label: "Equity ABC" }}
        columns={[{ id: "price", label: "Price change", metric: { id: "price", label: "Price", unit: "percent", decimals: 2, favorableDirection: "higher" } }]}
        rows={[
          { id: "1d", label: "1D", days: 1, comparisonTime: "2026-07-17", values: { price: 1.2 } },
          { id: "90d", label: "90D", days: 90, comparisonTime: "2026-04-19", values: { price: -3.1 } },
          { id: "365d", label: "1Y", days: 365, comparisonTime: "2025-07-18", values: { price: 8.4 } },
        ]}
      />,
    );

    expect(screen.getByText("1D")).toBeTruthy();
    expect(screen.getByText("90D")).toBeTruthy();
    expect(screen.queryByText("1Y")).toBeNull();
    expect(screen.getByText("+1.20%").closest("td")?.getAttribute("data-tone")).toBe("favorable");
    expect(screen.getByText("-3.10%").closest("td")?.getAttribute("data-tone")).toBe("adverse");
  });

  it("renders Quick History with a 90-day initial selection and configurable metrics", () => {
    const onWindowChange = vi.fn();
    const onMetricChange = vi.fn();
    render(
      <QuickHistory
        subject={{ id: "vol", label: "ABC 3M Volatility" }}
        metrics={[volatilityMetric, yieldMetric]}
        metricId="volatility"
        onMetricChange={onMetricChange}
        onWindowChange={onWindowChange}
        series={series}
        statistics={[{ id: "current", label: "Current", value: 9.3 }]}
      />,
    );

    expect(screen.getByRole("button", { name: "90D" }).getAttribute("data-active")).toBe("true");
    expect(screen.getByRole("button", { name: "90D" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Implied volatility" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "All" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "30D" }));
    fireEvent.click(screen.getByRole("button", { name: "Yield" }));
    expect(onWindowChange).toHaveBeenCalledWith("30d");
    expect(onMetricChange).toHaveBeenCalledWith("yield");
    expect(screen.getByRole("img", { name: "Implied volatility history for ABC 3M Volatility" })).toBeTruthy();
  });

  it("renders Quick Spread with multiple comparisons and separate underlying and derived charts", () => {
    render(
      <QuickSpread
        subject={{ id: "corporate", label: "Corporate 2031" }}
        comparisons={[{ id: "gov-1", label: "Government 2029" }, { id: "gov-2", label: "Government 2032" }]}
        metrics={[yieldMetric]}
        metricId="yield"
        spreadMetric={{ id: "spread", label: "Yield spread", unit: "basis-points", decimals: 2 }}
        underlyingSeries={series}
        spreadSeries={[{ ...series[0], id: "spread", label: "Corporate vs Government", points: series[0].points.map((point) => ({ ...point, value: point.value * 10 })) }]}
        statistics={[{ id: "current", label: "Current", value: 93 }]}
        formulaLabel="Corporate yield minus government yield, aligned by observation date."
      />,
    );

    expect(screen.getByRole("heading", { name: "Corporate 2031 vs Government 2029 / Government 2032" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "90D" }).getAttribute("data-active")).toBe("true");
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(screen.getByText("93.00 bp")).toBeTruthy();
  });

  it("keeps the Quick Spread structure for cross-sectional custom visualizations", () => {
    render(
      <QuickSpread
        subject={{ id: "cetes", label: "CETE universe" }}
        comparisons={[{ id: "government-curve", label: "Government construction curve" }]}
        metrics={[yieldMetric]}
        metricId="yield"
        spreadMetric={{ id: "rv", label: "Relative value", unit: "basis-points", decimals: 2 }}
        statistics={[{ id: "ranked", label: "Ranked", value: 18, displayValue: "18 CETES" }]}
        formulaLabel="CETE yield minus the maturity-aligned curve yield."
        showWindowSelector={false}
        underlyingVisualization={<div role="img" aria-label="CETE curve cross-section" />}
        spreadVisualization={<div role="img" aria-label="CETE relative-value ranking" />}
      />,
    );

    expect(screen.queryByRole("button", { name: "90D" })).toBeNull();
    expect(screen.getByRole("img", { name: "CETE curve cross-section" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "CETE relative-value ranking" })).toBeTruthy();
    expect(screen.getByText("18 CETES")).toBeTruthy();
  });

  it("hosts any quick component in an accessible dismissible dialog", () => {
    const onClose = vi.fn();
    render(
      <QuickAnalyticsDialog open ariaLabel="Quick analytics example" onClose={onClose}>
        <div>Independent content</div>
      </QuickAnalyticsDialog>,
    );

    expect(screen.getByRole("dialog", { name: "Quick analytics example" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
