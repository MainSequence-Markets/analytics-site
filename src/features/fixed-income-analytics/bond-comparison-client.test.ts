import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadBondComparison } from "./bond-comparison-client";

const coreApiPost = vi.hoisted(() => vi.fn());

vi.mock("@/lib/runtime/markets-runtime", () => ({
  coreApiGet: vi.fn(),
  coreApiPost,
}));

describe("Bond Comparison provider adapter", () => {
  beforeEach(() => coreApiPost.mockReset());

  it("maps a provider-neutral portfolio scope to the current provider contract", async () => {
    coreApiPost.mockResolvedValue({
      status: "ready",
      provider: "valmer",
      valuation_date: "2026-07-20",
      axis: "yield",
      instruments: frame(),
      scatter: frame(),
      regression: frame(),
      source_status: frame(),
    });
    const signal = new AbortController().signal;

    await loadBondComparison({
      scope: "portfolio_universe",
      groupUids: ["group-a", "group-b"],
      portfolioUids: ["portfolio-a"],
      valuationDate: "",
      securityTypes: ["91"],
      issuers: [],
      currencies: [],
      sectors: [],
      ratings: [],
      rateTypes: [],
      resetTypes: [],
      minDays: 1,
      maxDays: 12000,
      axis: "yield",
    }, signal);

    expect(coreApiPost).toHaveBeenCalledWith(
      "/workspace/fixed-income-analytics/bond-comparison",
      expect.objectContaining({
        provider: "valmer",
        scope: "portfolio_universe",
        group_uids: ["group-a", "group-b"],
        portfolio_uids: ["portfolio-a"],
      }),
      signal,
    );
  });
});

function frame() {
  return {
    schema: "core.tabular_frame@v1",
    status: "ready",
    error: null,
    columns: [],
    rows: [],
  };
}
