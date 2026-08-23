import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { TiieMBondRelativeValueRow } from "./tiie-m-bond-relative-value-model";
import { TiieMBondRelativeValueTable } from "./tiie-m-bond-relative-value-table";

afterEach(() => cleanup());

describe("TiieMBondRelativeValueTable", () => {
  it("groups the analytical columns and formats rates, spreads, and classifications", () => {
    render(<TiieMBondRelativeValueTable rows={rows} />);

    const table = screen.getByRole("table");
    expect(within(table).getByText("Security")).toBeTruthy();
    expect(within(table).getByText("Market Levels")).toBeTruthy();
    expect(within(table).getByText("Relative Value")).toBeTruthy();
    expect(within(table).getByText("7.2800%")).toBeTruthy();
    expect(within(table).getByText("+38.95 bp")).toBeTruthy();
    expect(within(table).getByText("-15.00 bp")).toBeTruthy();
    expect(within(table).getByText("Cheap to TIIE")).toBeTruthy();
    expect(within(table).getByText("Rich to TIIE")).toBeTruthy();
  });

  it("reveals interpolation, price, risk, and status details in a subrow", () => {
    render(<TiieMBondRelativeValueTable rows={rows} />);

    fireEvent.click(screen.getByRole("button", { name: "Expand M_CHEAP" }));

    expect(screen.getByText("TIIE interpolation")).toBeTruthy();
    expect(screen.getByText("1Y (365d) -> 5Y (1,825d)")).toBeTruthy();
    expect(screen.getByText("Clean 99.000000 · Dirty 100.000000")).toBeTruthy();
    expect(screen.getByText("Duration 0.9000")).toBeTruthy();
    expect(screen.getByText("Server-calculated current snapshot")).toBeTruthy();
  });

  it("sorts the table by the selected analytical column", () => {
    render(<TiieMBondRelativeValueTable rows={rows} />);

    fireEvent.click(screen.getByRole("button", { name: "Sort by Spread" }));

    const bodyRows = screen.getByRole("table").querySelectorAll("tbody .tiie-rv-table-row");
    expect(bodyRows[0]?.textContent).toContain("M_RICH");
    expect(bodyRows[1]?.textContent).toContain("M_CHEAP");
  });
});

const rows: TiieMBondRelativeValueRow[] = [
  {
    assetIdentifier: "M_CHEAP",
    series: "270101",
    name: "M-Bond Cheap",
    maturityDate: "2027-07-18",
    remainingDays: 365,
    remainingYears: 1,
    bondYieldPercent: 7.28,
    tiieRatePercent: 6.8905,
    spreadBp: 38.95,
    relativeValue: "cheap",
    status: "ranked",
    lowerCurveTenor: "1Y",
    lowerCurveDays: 365,
    upperCurveTenor: "5Y",
    upperCurveDays: 1_825,
    cleanPrice: 99,
    dirtyPrice: 100,
    duration: 0.9,
    liquidity: 1,
    valuationDate: "2026-07-18",
  },
  {
    assetIdentifier: "M_RICH",
    series: "310101",
    name: "M-Bond Rich",
    maturityDate: "2031-07-18",
    remainingDays: 1_825,
    remainingYears: 5,
    bondYieldPercent: 7.25,
    tiieRatePercent: 7.4,
    spreadBp: -15,
    relativeValue: "rich",
    status: "ranked",
    lowerCurveTenor: "5Y",
    lowerCurveDays: 1_825,
    upperCurveTenor: "5Y",
    upperCurveDays: 1_825,
    cleanPrice: 101,
    dirtyPrice: 102,
    duration: 4.1,
    liquidity: 2,
    valuationDate: "2026-07-18",
  },
];
