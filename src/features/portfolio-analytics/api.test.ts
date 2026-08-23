import { describe, expect, it } from "vitest";

import {
  CORE_SNAPSHOT_SECTIONS,
  PRICING_SNAPSHOT_SECTIONS,
  defaultSnapshotOptions,
  isPricingSnapshotSection,
  snapshotBody,
} from "./api";

describe("portfolio analytics snapshot request contracts", () => {
  it("classifies token exposure as core and maturity exposure as pricing", () => {
    expect(CORE_SNAPSHOT_SECTIONS).toEqual([
      "overview",
      "holdings",
      "performance",
      "token_exposures",
      "relative",
    ]);
    expect(PRICING_SNAPSHOT_SECTIONS).toEqual([
      "exposures",
      "maturity_exposures",
      "diagnostics",
    ]);
    expect(isPricingSnapshotSection("token_exposures")).toBe(false);
    expect(isPricingSnapshotSection("maturity_exposures")).toBe(true);
  });

  it("keeps page filters local to their snapshot defaults", () => {
    expect(defaultSnapshotOptions("overview")).toEqual({});
    expect(defaultSnapshotOptions("performance")).toMatchObject({
      value_row_limit: 5000,
    });
    expect(defaultSnapshotOptions("token_exposures")).toMatchObject({
      tokens: ["CETE", "BONO", "UDIBONO"],
    });
    expect(defaultSnapshotOptions("maturity_exposures")).toMatchObject({
      bucket_days: [365, 730, 1825, 3650, 7300],
    });
  });

  it("requests enriched weights only for weight-backed snapshots", () => {
    const selection = { groupUids: ["group-1"], portfolioUids: [] };

    expect(
      snapshotBody("overview", selection, { include_asset_detail: false })
        .include_asset_detail,
    ).toBe(false);
    expect(
      snapshotBody("token_exposures", selection, { include_asset_detail: false })
        .include_asset_detail,
    ).toBe(true);
    expect(
      snapshotBody("maturity_exposures", selection, { include_asset_detail: false })
        .include_asset_detail,
    ).toBe(true);
    expect(
      snapshotBody("performance", selection, { include_asset_detail: false })
        .include_asset_detail,
    ).toBe(false);
  });
});
