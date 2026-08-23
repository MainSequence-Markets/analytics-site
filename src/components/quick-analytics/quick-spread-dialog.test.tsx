import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuickSpreadDialog } from "./quick-spread-dialog";
import type { QuickSpreadDataSource } from "./types";

const resource = vi.hoisted(() => ({
  data: spreadResult(),
  error: null as Error | null,
  isLoading: false,
  isFetching: false,
}));

vi.mock("@/components/charts/echart", () => ({
  EChart: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));

vi.mock("@/lib/async-resource", () => ({
  useAsyncResource: () => ({ ...resource, refetch: vi.fn() }),
}));

const dataSource: QuickSpreadDataSource = {
  load: vi.fn(),
};

describe("QuickSpreadDialog", () => {
  beforeEach(() => {
    resource.data = spreadResult();
    resource.error = null;
    resource.isLoading = false;
  });
  afterEach(cleanup);

  it("opens a wide bounded spread surface with 90 days selected by default", () => {
    renderDialog();

    expect(screen.getByRole("dialog", { name: "Quick Spread for ALSEA 26-3" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "ALSEA 26-3 vs BONOS 341123" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "3M" }).getAttribute("data-active")).toBe("true");
    expect(screen.queryByRole("button", { name: "All" })).toBeNull();
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(screen.getByText("50.00 bp")).toBeTruthy();
  });

  it("shows a specific empty state when no common observations exist", () => {
    resource.data = { ...spreadResult(), spreadSeries: [{ id: "spread", label: "Spread", points: [] }] };
    renderDialog();

    expect(screen.getByText("No common Valmer yield observations exist for this window.")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});

function renderDialog() {
  return render(
    <QuickSpreadDialog
      subject={{ id: "91_ALSEA_26-3", label: "ALSEA 26-3" }}
      comparisons={[{ id: "M_BONOS_341123", label: "BONOS 341123" }]}
      metrics={[{ id: "yield", label: "Yield", unit: "percent", decimals: 4 }]}
      spreadMetric={{ id: "spread", label: "Yield spread", unit: "basis-points", decimals: 2 }}
      dataSource={dataSource}
      dataSourceId="test-bond-spread"
      windows={[
        { id: "1m", label: "1M", days: 30 },
        { id: "3m", label: "3M", days: 90 },
        { id: "6m", label: "6M", days: 180 },
        { id: "1y", label: "1Y", days: 365 },
      ]}
      initialWindowId="3m"
      emptyMessage="No common Valmer yield observations exist for this window."
      onClose={vi.fn()}
    />,
  );
}

function spreadResult() {
  return {
    underlyingSeries: [
      { id: "subject", label: "ALSEA 26-3", points: [{ time: "2026-07-17", value: 8.3 }] },
      { id: "reference", label: "BONOS 341123", points: [{ time: "2026-07-17", value: 7.8 }] },
    ],
    spreadSeries: [{ id: "spread", label: "Spread", points: [{ time: "2026-07-17", value: 50 }] }],
    statistics: [{ id: "current", label: "Current", value: 50 }],
    formulaLabel: "ALSEA 26-3 yield - BONOS 341123 yield; common dates only.",
    coverage: { observationCount: 1 },
  };
}
