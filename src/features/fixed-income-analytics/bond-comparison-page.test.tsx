import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssetActionProvider } from "@/components/data-grid/asset-action-provider";

import { BondComparisonLayout } from "./bond-comparison-layout";
import { BondComparisonPage } from "./bond-comparison-page";

const { useAsyncResourceMock } = vi.hoisted(() => ({
  useAsyncResourceMock: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("ag-grid-community", () => ({
  AllCommunityModule: {},
  ModuleRegistry: { registerModules: vi.fn() },
}));

vi.mock("ag-grid-react", () => ({
  AgGridReact: ({ rowData, columnDefs, onCellClicked }: {
    rowData: Array<Record<string, unknown>>;
    columnDefs: Array<{
      field: string;
      cellRenderer?: (params: { data: Record<string, unknown> }) => React.ReactNode;
    }>;
    onCellClicked?: (params: {
      data: Record<string, unknown>;
      colDef: { field: string };
      value: unknown;
      event: MouseEvent;
    }) => void;
  }) => {
    const referenceColumn = columnDefs.find((column) => column.field === "referenceMBond");
    const holderColumn = columnDefs.find((column) => column.field === "portfolioHolderCount");
    return (
      <div>
        {rowData.map((row) => (
          <div
            className="ag-cell"
            key={String(row.assetIdentifier)}
            onClick={(event) => referenceColumn && onCellClicked?.({
              data: row,
              colDef: referenceColumn,
              value: row.referenceMBond,
              event: event.nativeEvent,
            })}
          >
            {referenceColumn?.cellRenderer?.({ data: row })}
            {holderColumn?.cellRenderer?.({ data: row })}
          </div>
        ))}
      </div>
    );
  },
}));

vi.mock("@/components/charts/echart", () => ({
  EChart: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
}));

vi.mock("@/components/data-grid/use-command-center-grid-theme", () => ({
  useCommandCenterGridTheme: () => ({ theme: {}, headerHeight: 32, rowHeight: 36 }),
}));

vi.mock("@/lib/async-resource", () => ({
  useAsyncResource: useAsyncResourceMock,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("BondComparisonPage", () => {
  it("keeps portfolio selection explicit and does not expose unsupported saved searches", () => {
    render(
      <AssetActionProvider>
        <BondComparisonLayout><BondComparisonPage /></BondComparisonLayout>
      </AssetActionProvider>,
    );

    expect(screen.getByRole("button", { name: "Entire market" }).getAttribute("data-active")).toBe("true");
    expect(screen.getByRole("button", { name: "From portfolios" })).toBeTruthy();
    expect(screen.queryByText("Active portfolio universe")).toBeNull();
    expect(screen.queryByText("Custom universe")).toBeNull();
    expect(screen.queryByText("Saved searches")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "From portfolios" }));
    expect(screen.getByText("No portfolios selected")).toBeTruthy();
    expect(screen.getByText("Portfolio groups")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use selected portfolios" })).toBeTruthy();
  });

  it("waits for an explicit Security Type selection before loading comparison results", () => {
    render(
      <AssetActionProvider>
        <BondComparisonLayout><BondComparisonPage /></BondComparisonLayout>
      </AssetActionProvider>,
    );

    expect(screen.getByText("Choose Security Type")).toBeTruthy();
    expect(comparisonResourceCall()?.enabled).toBe(false);
    expect(screen.queryByRole("img", { name: /bond comparison scatter plot/i })).toBeNull();

    fireEvent.click(screen.getByText("Choose Security Type"));
    fireEvent.click(screen.getByRole("checkbox", { name: "91" }));
    fireEvent.click(screen.getByRole("button", { name: /run comparison/i }));

    expect(comparisonResourceCall()?.enabled).toBe(true);
    expect(screen.getByRole("img", { name: /bond comparison scatter plot/i })).toBeTruthy();
  });

  it("offers Quick Spread through the Reference M-Bond asset menu", () => {
    render(
      <AssetActionProvider>
        <BondComparisonLayout><BondComparisonPage /></BondComparisonLayout>
      </AssetActionProvider>,
    );

    fireEvent.click(screen.getByText("Choose Security Type"));
    fireEvent.click(screen.getByRole("checkbox", { name: "91" }));
    fireEvent.click(screen.getByRole("button", { name: /run comparison/i }));

    fireEvent.click(screen.getByText("BONOS 341123"));

    expect(screen.getByRole("menu", { name: "Actions for M_BONOS_341123" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /security analysis/i })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /historical/i })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /change/i })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("menuitem", { name: /quick spread/i }));

    expect(screen.getByRole("dialog", { name: "Quick Spread for ALSEA 26-3" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "ALSEA 26-3 vs BONOS 341123" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "3M" }).getAttribute("data-active")).toBe("true");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByText("60.00 bp")).toBeTruthy();
  });

  it("loads latest portfolio holders only after the user requests them", () => {
    render(
      <AssetActionProvider>
        <BondComparisonLayout><BondComparisonPage /></BondComparisonLayout>
      </AssetActionProvider>,
    );

    fireEvent.click(screen.getByText("Choose Security Type"));
    fireEvent.click(screen.getByRole("checkbox", { name: "91" }));
    fireEvent.click(screen.getByRole("button", { name: /run comparison/i }));

    expect(portfolioHoldersResourceCall()?.enabled).toBe(false);
    expect(screen.getByRole("button", { name: "Find holders" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Find holders" }));

    expect(portfolioHoldersResourceCall()?.enabled).toBe(true);
    expect(screen.getByRole("button", { name: /view holder positions · 1 portfolios/i })).toBeTruthy();
    const aggregateDialog = screen.getByRole("dialog", { name: "Portfolio holder positions" });
    expect(aggregateDialog).toBeTruthy();
    expect(aggregateDialog.textContent).toContain("1 portfolio holds 1 of 1 filtered securities across 1 current position");
    fireEvent.click(screen.getByRole("button", {
      name: "Show 1 portfolio holders for 91_ALSEA_26-3",
    }));

    expect(screen.getByRole("dialog", {
      name: "Portfolio holders for 91_ALSEA_26-3",
    })).toBeTruthy();
  });

  it("shows exact metric coverage instead of a vague partial badge", () => {
    render(
      <AssetActionProvider>
        <BondComparisonLayout><BondComparisonPage /></BondComparisonLayout>
      </AssetActionProvider>,
    );

    fireEvent.click(screen.getByText("Choose Security Type"));
    fireEvent.click(screen.getByRole("checkbox", { name: "91" }));
    fireEvent.click(screen.getByRole("button", { name: /run comparison/i }));

    expect(screen.getByText("1Y spread z-score coverage · 0 of 1")).toBeTruthy();
    expect(screen.getByText(/requires at least 30 valid SOBRETASA observations in the 365 days before the valuation date/i)).toBeTruthy();
    expect(screen.queryByText(/PiP comparison fields/i)).toBeNull();
  });
});

useAsyncResourceMock.mockImplementation(({
  key,
  enabled = true,
}: {
  key: unknown[];
  enabled?: boolean;
}) => ({
  data: enabled ? resourceData(key) : undefined,
  error: null,
  isLoading: false,
  isFetching: false,
  refetch: vi.fn(),
}));

function comparisonResourceCall(): { enabled?: boolean } | undefined {
  return [...useAsyncResourceMock.mock.calls]
    .reverse()
    .map(([options]) => options as { key?: unknown[]; enabled?: boolean })
    .find((options) => options.key?.[1] === "bond-comparison");
}

function portfolioHoldersResourceCall(): { enabled?: boolean } | undefined {
  return [...useAsyncResourceMock.mock.calls]
    .reverse()
    .map(([options]) => options as { key?: unknown[]; enabled?: boolean })
    .find((options) => options.key?.[0] === "portfolio-holders");
}

function resourceData(key: unknown[]) {
  if (key[0] === "portfolio-holders") {
    return {
      status: "ready",
      requestedAssetCount: 1,
      matchedAssetCount: 1,
      portfolioCount: 1,
      holdings: [{
        assetUid: "11111111-1111-4111-8111-111111111111",
        assetIdentifier: "91_ALSEA_26-3",
        portfolioUid: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        portfolioIdentifier: "Portfolio A",
        weight: 0.125,
        side: "long",
        weightsAt: "2026-07-17T00:00:00Z",
        groups: [{
          groupUid: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          displayName: "Government Funds",
        }],
      }],
    };
  }
  if (key[0] === "quick-spread") {
    return {
      underlyingSeries: [
        { id: "subject", label: "ALSEA 26-3", points: [{ time: "2026-07-17", value: 8.4 }] },
        { id: "reference", label: "BONOS 341123", points: [{ time: "2026-07-17", value: 7.8 }] },
      ],
      spreadSeries: [{ id: "spread", label: "Spread", points: [{ time: "2026-07-17", value: 60 }] }],
      statistics: [{ id: "current", label: "Current", value: 60 }],
      formulaLabel: "ALSEA 26-3 yield - BONOS 341123 yield; common Valmer observation dates only.",
      coverage: { observationCount: 1, coveragePercent: 100, missingObservations: 0 },
    };
  }
  if (key[1] === "bond-comparison-filters") {
    return {
      providers: ["valmer"],
      valuation_dates: ["2026-07-17"],
      selected_valuation_date: "2026-07-17",
      security_types: ["91"],
      issuers: ["ALSEA"],
      currencies: ["MXN"],
      sectors: ["Corporate"],
      ratings: ["AAA"],
      rate_types: ["Floating"],
      reset_types: ["TIIE 28"],
      min_days: 1,
      max_days: 12000,
      instrument_count: 1,
      unavailable_filters: ["Group", "ESG"],
    };
  }
  return {
    status: "ready",
    provider: "valmer",
    valuation_date: "2026-07-17",
    axis: "yield",
    instruments: frame([{
      asset_uid: "11111111-1111-4111-8111-111111111111",
      asset_identifier: "91_ALSEA_26-3",
      security_type: "91",
      issuer: "ALSEA",
      series: "26-3",
      name: "Alsea certificate",
      rate_type: "Floating",
      reset_type: "TIIE 28",
      reference_m_bond: "BONOS 341123",
      reference_m_bond_identifier: "M_BONOS_341123",
      reference_m_bond_yield: 7.8,
      yield_rate: 8.4,
      yield_vs_reference_bp: 60,
      valuation_date: "2026-07-17T00:00:00Z",
    }]),
    scatter: frame([]),
    regression: frame([]),
    source_status: frame([
      { capability: "Valmer", status: "ready" },
      {
        capability: "1Y spread z-score coverage",
        status: "unavailable",
        available_count: 0,
        total_count: 1,
      },
    ]),
  };
}

function frame(rows: Record<string, unknown>[]) {
  return { status: "ready", columns: Object.keys(rows[0] ?? {}), rows };
}
