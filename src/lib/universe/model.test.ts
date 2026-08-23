import { describe, expect, it } from "vitest";

import {
  normalizeUniverseSelection,
  sameUniverseSelection,
  universeGroupUids,
  universePortfolioUids,
} from "./model";

describe("portfolio universe model", () => {
  it("normalizes several groups and explicit portfolios deterministically", () => {
    const normalized = normalizeUniverseSelection({
      groups: [
        { uid: "group-b", label: "Group B" },
        { uid: "group-a", label: "Group A" },
        { uid: "group-b", label: "Group B duplicate" },
      ],
      portfolioMode: "explicit",
      portfolios: [
        { uid: "portfolio-b", label: "Portfolio B" },
        { uid: "portfolio-a", label: "Portfolio A" },
      ],
    });

    expect(universeGroupUids(normalized)).toEqual(["group-a", "group-b"]);
    expect(universePortfolioUids(normalized)).toEqual(["portfolio-a", "portfolio-b"]);
    expect(sameUniverseSelection(normalized, {
      ...normalized,
      groups: [...normalized.groups].reverse(),
      portfolios: [...normalized.portfolios].reverse(),
    })).toBe(true);
  });

  it("does not retain an empty explicit portfolio mode", () => {
    const normalized = normalizeUniverseSelection({
      groups: [{ uid: "group-a", label: "Group A" }],
      portfolioMode: "explicit",
      portfolios: [],
    });

    expect(normalized.portfolioMode).toBe("all-group-portfolios");
    expect(universePortfolioUids(normalized)).toEqual([]);
  });
});
