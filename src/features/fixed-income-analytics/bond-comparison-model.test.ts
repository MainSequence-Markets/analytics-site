import { describe, expect, it } from "vitest";

import type { TabularFrame } from "@/lib/api/types";

import {
  comparisonCellFormat,
  comparisonRegression,
  comparisonRows,
  comparisonScatterRows,
} from "./bond-comparison-model";

describe("bond comparison model", () => {
  it("maps exact Valmer fields and spread regression output", () => {
    const instruments = frame([{
      asset_uid: "11111111-1111-4111-8111-111111111111",
      asset_identifier: "91_ACME_27",
      security_type: "91",
      issuer: "ACME",
      series: "27",
      rate_type: "Floating",
      reset_type: "TIIE 28",
      market_segment: "Corporate",
      yield_rate: 9.25,
      spread: 1.45,
      yield_change_bp: 4,
      spread_change_bp: 2,
      spread_z_score_1y: 1.25,
      coupon_carry_30d_bp: 72.4,
      convexity: 0.84,
      duration: 1.8,
      reference_m_bond: "M BONOS 280302",
      reference_m_bond_identifier: "M_BONOS_280302",
      residual: 0.12,
      relative_signal: "Cheap",
    }]);
    const scatter = frame([{
      asset_identifier: "91_ACME_27",
      instrument_label: "ACME 27",
      duration: 1.8,
      value: 1.45,
      residual: 0.12,
      rate_type: "Floating",
    }]);
    const regression = frame([{
      status: "ready",
      intercept: 1.1,
      slope: 0.2,
      r_squared: 0.75,
      observation_count: 12,
      x_min: 0.5,
      x_max: 8,
    }]);

    expect(comparisonRows(instruments)[0]).toMatchObject({
      assetUid: "11111111-1111-4111-8111-111111111111",
      assetIdentifier: "91_ACME_27",
      portfolioHolderCount: null,
      rateType: "Floating",
      spread: 1.45,
      spreadZScore1Y: 1.25,
      couponCarry30DBp: 72.4,
      yieldChangeBp: 4,
      spreadChangeBp: 2,
      convexity: 0.84,
      referenceMBondIdentifier: "M_BONOS_280302",
      relativeSignal: "Cheap",
    });
    expect(comparisonScatterRows(scatter)[0]).toMatchObject({
      instrumentLabel: "ACME 27",
      value: 1.45,
    });
    expect(comparisonRegression(regression)).toMatchObject({
      status: "ready",
      slope: 0.2,
      rSquared: 0.75,
      observationCount: 12,
    });
  });

  it("assigns financial-direction formatting to comparison cells", () => {
    const row = comparisonRows(frame([{
      asset_identifier: "91_ACME_27",
      yield_change_bp: 4,
      spread_change_bp: -3,
      spread_z_score_1y: 1.25,
      residual: -0.2,
      relative_signal: "Cheap",
      coupon_carry_30d_bp: 72.4,
      daily_change_pct: -0.8,
      rating: "HR BB+",
      suspension_status: "SUSPENDED",
    }]))[0];

    expect(comparisonCellFormat(row, "yieldChangeBp")).toMatchObject({ tone: "adverse", direction: "positive" });
    expect(comparisonCellFormat(row, "spreadChangeBp")).toMatchObject({ tone: "favorable", direction: "negative" });
    expect(comparisonCellFormat(row, "spreadZScore1Y")).toMatchObject({
      tone: "favorable",
      intensity: 1.25 / 3,
      direction: "positive",
    });
    expect(comparisonCellFormat(row, "residual")?.tone).toBe("adverse");
    expect(comparisonCellFormat(row, "relativeSignal")?.tone).toBe("favorable");
    expect(comparisonCellFormat(row, "couponCarry30DBp")?.tone).toBe("favorable");
    expect(comparisonCellFormat(row, "dailyChangePct")?.tone).toBe("adverse");
    expect(comparisonCellFormat(row, "rating")?.tone).toBe("watch");
    expect(comparisonCellFormat(row, "suspensionStatus")?.tone).toBe("adverse");
  });

  it("classifies investment-grade and distressed ratings without coloring unrated text", () => {
    const base = comparisonRows(frame([{ asset_identifier: "91_ACME_27" }]))[0];

    expect(comparisonCellFormat({ ...base, rating: "AAA(mex)" }, "rating")?.tone).toBe("favorable");
    expect(comparisonCellFormat({ ...base, rating: "Baa2.mx" }, "rating")?.tone).toBe("favorable");
    expect(comparisonCellFormat({ ...base, rating: "CCC" }, "rating")?.tone).toBe("adverse");
    expect(comparisonCellFormat({ ...base, rating: "Not rated" }, "rating")).toBeNull();
  });
});

function frame(rows: Record<string, unknown>[]): TabularFrame {
  return {
    status: "ready",
    columns: Object.keys(rows[0] ?? {}),
    rows,
  };
}
