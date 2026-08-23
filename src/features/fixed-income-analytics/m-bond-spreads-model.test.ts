import { describe, expect, it } from "vitest";

import type { TabularFrame } from "@/lib/api/types";

import {
  mBondBenchmarkRows,
  mBondSpreadSeries,
  mBondSpreadStatistics,
} from "./m-bond-spreads-model";

describe("M-Bond spread model", () => {
  it("maps selected benchmarks and preserves bp series direction", () => {
    const benchmarks = frame([
      {
        target_tenor: "2Y",
        asset_identifier: "M_BONOS_280302",
        series: "280302",
        name: "M 2Y",
        maturity_date: "2028-03-02",
        remaining_years: 1.62,
        tenor_distance_days: 139,
        yield_rate: 7.1,
        selection_method: "nearest_tenor",
      },
    ]);
    const spreads = frame([
      { time_index: "2026-07-16T00:00:00Z", spread: "2s10s", spread_bp: 42.5 },
      { time_index: "2026-07-17T00:00:00Z", spread: "2s10s", spread_bp: 45.0 },
    ]);

    expect(mBondBenchmarkRows(benchmarks)[0]).toMatchObject({
      targetTenor: "2Y",
      assetIdentifier: "M_BONOS_280302",
      yieldRate: 7.1,
    });
    expect(mBondSpreadSeries(spreads)).toEqual([
      { name: "2s10s", data: [["2026-07-16T00:00:00Z", 42.5], ["2026-07-17T00:00:00Z", 45]] },
    ]);
  });

  it("keeps insufficient history visible without inventing a signal", () => {
    const statistics = frame([
      {
        spread: "10s30s",
        formula: "(30Y yield - 10Y yield) x 100",
        status: "insufficient_history",
        observation_count: 12,
        current_bp: 18,
        mean_bp: 16,
        state: "Insufficient history",
        action: "No signal",
        conviction: 0,
      },
    ]);

    expect(mBondSpreadStatistics(statistics)[0]).toMatchObject({
      spread: "10s30s",
      status: "insufficient_history",
      observationCount: 12,
      action: "No signal",
      conviction: 0,
    });
  });
});

function frame(rows: Record<string, unknown>[]): TabularFrame {
  return {
    status: "ready",
    columns: Object.keys(rows[0] ?? {}),
    rows,
  };
}
