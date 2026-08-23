import { describe, expect, it } from "vitest";

import { portfolioWeightReadiness } from "./portfolio-readiness";

describe("portfolioWeightReadiness", () => {
  it("keeps the universe pending until portfolio discovery settles", () => {
    expect(portfolioWeightReadiness([], [], false).status).toBe("loading");
  });

  it("reports a selected universe with no portfolios", () => {
    expect(portfolioWeightReadiness([], [], true)).toEqual({
      status: "no-portfolios",
      portfolioCount: 0,
      weightedPortfolioCount: 0,
      portfoliosWithoutWeights: [],
    });
  });

  it("preserves and describes portfolios that have no weights", () => {
    expect(portfolioWeightReadiness(
      [{ portfolio_uid: "portfolio-1", portfolio: "APIBONO", portfolio_identifier: "APIBONO" }],
      [],
      true,
    )).toEqual({
      status: "no-weights",
      portfolioCount: 1,
      weightedPortfolioCount: 0,
      portfoliosWithoutWeights: [{
        uid: "portfolio-1",
        label: "APIBONO",
        identifier: "APIBONO",
        reason: "No latest portfolio weights were returned.",
      }],
    });
  });

  it("continues the normal workflow when portfolios have weights", () => {
    const result = portfolioWeightReadiness(
      [{ portfolio_uid: "portfolio-1", portfolio: "Weighted fund" }],
      [{ portfolio_uid: "portfolio-1", asset_identifier: "M_BONOS_311127", weight: 1 }],
      true,
    );

    expect(result.status).toBe("ready");
    expect(result.weightedPortfolioCount).toBe(1);
    expect(result.portfoliosWithoutWeights).toEqual([]);
  });

  it("keeps weighted portfolios usable while identifying missing portfolios", () => {
    const result = portfolioWeightReadiness(
      [
        { portfolio_uid: "portfolio-1", portfolio: "Weighted fund" },
        { portfolio_uid: "portfolio-2", portfolio: "Missing fund" },
      ],
      [
        { portfolio_uid: "portfolio-1", asset_identifier: "M_BONOS_311127", weight: 1 },
      ],
      true,
    );

    expect(result.status).toBe("ready");
    expect(result.weightedPortfolioCount).toBe(1);
    expect(result.portfoliosWithoutWeights.map((portfolio) => portfolio.label)).toEqual([
      "Missing fund",
    ]);
  });
});
