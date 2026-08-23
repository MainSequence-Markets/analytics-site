export type PortfolioWithoutWeights = {
  uid: string;
  label: string;
  identifier: string;
  reason: string;
};

export type PortfolioWeightReadiness =
  | {
      status: "loading";
      portfolioCount: 0;
      weightedPortfolioCount: 0;
      portfoliosWithoutWeights: [];
    }
  | {
      status: "no-portfolios";
      portfolioCount: 0;
      weightedPortfolioCount: 0;
      portfoliosWithoutWeights: [];
    }
  | {
      status: "no-weights";
      portfolioCount: number;
      weightedPortfolioCount: 0;
      portfoliosWithoutWeights: PortfolioWithoutWeights[];
    }
  | {
      status: "ready";
      portfolioCount: number;
      weightedPortfolioCount: number;
      portfoliosWithoutWeights: PortfolioWithoutWeights[];
    };

export function portfolioWeightReadiness(
  selectedPortfolios: Record<string, unknown>[],
  latestWeights: Record<string, unknown>[],
  settled: boolean,
): PortfolioWeightReadiness {
  if (!selectedPortfolios.length) {
    return settled
      ? {
          status: "no-portfolios",
          portfolioCount: 0,
          weightedPortfolioCount: 0,
          portfoliosWithoutWeights: [],
        }
      : {
          status: "loading",
          portfolioCount: 0,
          weightedPortfolioCount: 0,
          portfoliosWithoutWeights: [],
        };
  }

  if (!latestWeights.length && !settled) {
    return {
      status: "loading",
      portfolioCount: 0,
      weightedPortfolioCount: 0,
      portfoliosWithoutWeights: [],
    };
  }

  const weightedPortfolioUids = new Set(
    latestWeights
      .map((row) => normalized(row.portfolio_uid))
      .filter(Boolean),
  );
  const weightedPortfolioIdentifiers = new Set(
    latestWeights
      .map((row) => normalized(row.portfolio_identifier))
      .filter(Boolean),
  );

  let weightedPortfolioCount = 0;
  const portfoliosWithoutWeights: PortfolioWithoutWeights[] = [];
  for (const portfolio of selectedPortfolios) {
    const uid = normalized(portfolio.portfolio_uid);
    const identifier = normalized(portfolio.portfolio_identifier);
    if (weightedPortfolioUids.has(uid) || weightedPortfolioIdentifiers.has(identifier)) {
      weightedPortfolioCount += 1;
      continue;
    }
    const label = normalized(portfolio.portfolio ?? portfolio.portfolio_name)
      || identifier
      || uid
      || "Unnamed portfolio";
    portfoliosWithoutWeights.push({
      uid,
      label,
      identifier: identifier || label,
      reason: "No latest portfolio weights were returned.",
    });
  }

  if (weightedPortfolioCount === 0) {
    return {
      status: "no-weights",
      portfolioCount: selectedPortfolios.length,
      weightedPortfolioCount,
      portfoliosWithoutWeights,
    };
  }
  return {
    status: "ready",
    portfolioCount: selectedPortfolios.length,
    weightedPortfolioCount,
    portfoliosWithoutWeights,
  };
}

function normalized(value: unknown): string {
  return value == null ? "" : String(value).trim();
}
