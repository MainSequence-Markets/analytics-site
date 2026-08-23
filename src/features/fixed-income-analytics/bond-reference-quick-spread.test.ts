import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BondComparisonRow } from "./bond-comparison-model";
import {
  bondReferenceSpreadSelection,
  loadBondReferenceSpread,
} from "./bond-reference-quick-spread";

const coreApiPost = vi.hoisted(() => vi.fn());

vi.mock("@/lib/runtime/markets-runtime", () => ({
  coreApiPost,
}));

describe("bond reference Quick Spread", () => {
  beforeEach(() => coreApiPost.mockReset());

  it("builds the launch selection from the comparison row without reassigning the reference", () => {
    const selection = bondReferenceSpreadSelection(comparisonRow());

    expect(selection).toEqual({
      subject: {
        id: "91_ALSEA_26-3",
        label: "ALSEA 26-3",
        description: "91 · Alsea certificate",
      },
      comparison: {
        id: "M_BONOS_341123",
        label: "BONOS 341123",
        description: "Assigned nearest quoted M/BONOS maturity",
      },
      asOf: "2026-07-17",
    });
  });

  it("loads two bounded histories and calculates basis-point spreads on common dates only", async () => {
    coreApiPost
      .mockResolvedValueOnce(historyResponse({
        assetIdentifier: "91_ALSEA_26-3",
        issuer: "ALSEA",
        series: "26-3",
        rows: [
          ["2026-07-14", 8.0],
          ["2026-07-15", 8.2],
          ["2026-07-17", 8.4],
        ],
        availableMarketDates: 4,
      }))
      .mockResolvedValueOnce(historyResponse({
        assetIdentifier: "M_BONOS_341123",
        issuer: "BONOS",
        series: "341123",
        rows: [
          ["2026-07-14", 7.5],
          ["2026-07-16", 7.7],
          ["2026-07-17", 7.8],
        ],
        availableMarketDates: 4,
      }));

    const result = await loadBondReferenceSpread({
      subjectId: "91_ALSEA_26-3",
      comparisonIds: ["M_BONOS_341123"],
      metricId: "yield",
      windowDays: 90,
      asOf: "2026-07-17T13:00:00Z",
    }, new AbortController().signal);

    expect(coreApiPost).toHaveBeenCalledTimes(2);
    const subjectCall = coreApiPost.mock.calls[0];
    const comparisonCall = coreApiPost.mock.calls[1];
    expect(subjectCall[0]).toBe("/workspace/fixed-income-analytics/bonds/history");
    expect(subjectCall[1]).toMatchObject({
      asset_identifier: "91_ALSEA_26-3",
      valuation_date: "2026-07-17",
      metric: "yield",
      period: "3m",
    });
    expect(comparisonCall[0]).toBe("/workspace/fixed-income-analytics/bonds/history");
    expect(comparisonCall[1]).toMatchObject({
      asset_identifier: "M_BONOS_341123",
      valuation_date: "2026-07-17",
      metric: "yield",
      period: "3m",
    });
    expect(result.underlyingSeries[0].points.map((point) => point.time)).toEqual([
      "2026-07-14T00:00:00.000Z",
      "2026-07-17T00:00:00.000Z",
    ]);
    expect(result.spreadSeries[0].points[0].value).toBeCloseTo(50);
    expect(result.spreadSeries[0].points[1].value).toBeCloseTo(60);
    expect(result.statistics[0].value).toBeCloseTo(60);
    expect(result.statistics[1].value).toBeCloseTo(55);
    expect(result.statistics[2].value).toBeCloseTo(50);
    expect(result.statistics[3].value).toBeCloseTo(60);
    expect(result.coverage).toEqual({
      observationCount: 2,
      coveragePercent: 50,
      missingObservations: 2,
      sourceLabel: "Valmer · yield observations on common dates",
    });
    expect(result.formulaLabel).toContain("ALSEA 26-3 yield - BONOS 341123 yield");
  });

  it("deduplicates the history request when the selected bond is its own reference", async () => {
    coreApiPost.mockResolvedValue(historyResponse({
      assetIdentifier: "M_BONOS_341123",
      issuer: "BONOS",
      series: "341123",
      rows: [["2026-07-17", 8.4]],
      availableMarketDates: 1,
    }));

    const result = await loadBondReferenceSpread({
      subjectId: "M_BONOS_341123",
      comparisonIds: ["M_BONOS_341123"],
      metricId: "yield",
      windowDays: 30,
    }, new AbortController().signal);

    expect(coreApiPost).toHaveBeenCalledOnce();
    expect(result.spreadSeries[0].points[0].value).toBe(0);
  });

  it("rejects unbounded or unsupported history windows", async () => {
    await expect(loadBondReferenceSpread({
      subjectId: "91_ALSEA_26-3",
      comparisonIds: ["M_BONOS_341123"],
      metricId: "yield",
      windowDays: 10000,
    }, new AbortController().signal)).rejects.toThrow("Unsupported bond reference spread window");
    expect(coreApiPost).not.toHaveBeenCalled();
  });
});

function historyResponse({
  assetIdentifier,
  issuer,
  series,
  rows,
  availableMarketDates,
}: {
  assetIdentifier: string;
  issuer: string;
  series: string;
  rows: Array<[string, number]>;
  availableMarketDates: number;
}) {
  const values = rows.map(([, value]) => value);
  return {
    status: "ready",
    instrument: {
      asset_identifier: assetIdentifier,
      security_type: assetIdentifier.startsWith("M_") ? "M" : "91",
      issuer,
      series,
      name: assetIdentifier,
    },
    metric: "yield",
    period: "3m",
    series: {
      status: "ready",
      columns: ["time_index", "value"],
      rows: rows.map(([time_index, value]) => ({ time_index, value })),
    },
    statistics: {
      status: "ready",
      columns: [],
      rows: [{
        current: values.at(-1) ?? null,
        mean: values.length ? values.reduce((total, value) => total + value, 0) / values.length : null,
        minimum: values.length ? Math.min(...values) : null,
        maximum: values.length ? Math.max(...values) : null,
        observation_count: values.length,
        available_market_dates: availableMarketDates,
        missing_observations: Math.max(availableMarketDates - values.length, 0),
        coverage_pct: availableMarketDates ? values.length / availableMarketDates * 100 : null,
      }],
    },
    source_status: { status: "ready", columns: [], rows: [] },
  };
}

function comparisonRow(): BondComparisonRow {
  return {
    assetIdentifier: "91_ALSEA_26-3",
    securityType: "91",
    issuer: "ALSEA",
    series: "26-3",
    name: "Alsea certificate",
    referenceMBond: "BONOS 341123",
    referenceMBondIdentifier: "M_BONOS_341123",
    valuationDate: "2026-07-17T00:00:00Z",
  } as BondComparisonRow;
}
