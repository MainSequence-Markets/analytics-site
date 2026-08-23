import { describe, expect, it } from "vitest";

import type { TabularFrame } from "@/lib/api/types";

import {
  latestPolicySnapshot,
  mexicoUSBenchmarks,
  mexicoUSSpreadSeries,
  mexicoUSStatistics,
  mexicoUSYieldSeries,
} from "./mexico-us-spread-model";

describe("Mexico-US spread model", () => {
  it("maps benchmark comparison rows and both yield legs", () => {
    const benchmarks = frame([{
      target_tenor: "2Y",
      m_bond_identifier: "M_BONOS_280302",
      m_bond_series: "280302",
      m_bond_maturity_date: "2028-03-02",
      m_bond_yield_percent: 7.24,
      treasury_identifier: "US_TREASURY_CMT_2Y",
      treasury_yield_percent: 4.16,
      common_date: "2026-07-16T00:00:00Z",
      spread_bp: 308,
      status: "ready",
    }]);
    const yields = frame([{
      time_index: "2026-07-16T00:00:00Z",
      target_tenor: "2Y",
      m_bond_yield_percent: 7.24,
      treasury_yield_percent: 4.16,
    }]);

    expect(mexicoUSBenchmarks(benchmarks)[0]).toMatchObject({
      tenor: "2Y",
      mBondIdentifier: "M_BONOS_280302",
      spreadBp: 308,
    });
    expect(mexicoUSYieldSeries(yields)).toEqual([
      { name: "MX 2Y", data: [["2026-07-16T00:00:00Z", 7.24]] },
      { name: "US 2Y", data: [["2026-07-16T00:00:00Z", 4.16]] },
    ]);
  });

  it("preserves spread direction, signal status, and the latest policy snapshot", () => {
    const spreads = frame([
      { time_index: "2026-07-16T00:00:00Z", target_tenor: "10Y", spread_bp: 448 },
      { time_index: "2026-07-17T00:00:00Z", target_tenor: "10Y", spread_bp: 450 },
    ]);
    const statistics = frame([{
      target_tenor: "10Y",
      status: "ready",
      observation_count: 40,
      current_bp: 450,
      mean_bp: 420,
      z_score: 1.7,
      state: "Wide / entry",
      action: "Long M-Bond / short Treasury",
      conviction: 3,
    }]);
    const policy = frame([{
      time_index: "2026-07-17T00:00:00Z",
      banxico_rate_percent: 7.5,
      fed_rate_percent: 3.75,
      policy_differential_bp: 375,
    }]);

    expect(mexicoUSSpreadSeries(spreads)[0]).toEqual({
      name: "10Y spread",
      data: [["2026-07-16T00:00:00Z", 448], ["2026-07-17T00:00:00Z", 450]],
    });
    expect(mexicoUSStatistics(statistics)[0]).toMatchObject({
      tenor: "10Y",
      action: "Long M-Bond / short Treasury",
      zScore: 1.7,
    });
    expect(latestPolicySnapshot(policy)).toEqual({
      date: "2026-07-17T00:00:00Z",
      banxicoRatePercent: 7.5,
      fedRatePercent: 3.75,
      differentialBp: 375,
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
