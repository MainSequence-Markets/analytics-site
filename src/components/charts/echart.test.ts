import { describe, expect, it } from "vitest";

import { groupedCategoricalBarOption } from "./echart";

describe("grouped portfolio exposure chart", () => {
  it("keeps every portfolio as a separate series instead of summing funds", () => {
    const option = groupedCategoricalBarOption(
      [
        { token: "CETE", portfolio_name: "Fund A", weight: 0.2 },
        { token: "BONO", portfolio_name: "Fund A", weight: 0.8 },
        { token: "CETE", portfolio_name: "Fund B", weight: 0.7 },
        { token: "BONO", portfolio_name: "Fund B", weight: 0.3 },
      ],
      "token",
      "portfolio_name",
      "weight",
    ) as {
      xAxis: { data: string[] };
      series: Array<{ name: string; data: number[] }>;
    };

    expect(option.xAxis.data).toEqual(["CETE", "BONO"]);
    expect(option.series).toEqual([
      expect.objectContaining({ name: "Fund A", data: [0.2, 0.8] }),
      expect.objectContaining({ name: "Fund B", data: [0.7, 0.3] }),
    ]);
  });

  it("fills an absent category with zero for aligned grouped bars", () => {
    const option = groupedCategoricalBarOption(
      [
        { bucket: "0–365d", portfolio: "Fund A", weight: 1 },
        { bucket: ">365d", portfolio: "Fund B", weight: 1 },
      ],
      "bucket",
      "portfolio",
      "weight",
    ) as { series: Array<{ name: string; data: number[] }> };

    expect(option.series).toEqual([
      expect.objectContaining({ name: "Fund A", data: [1, 0] }),
      expect.objectContaining({ name: "Fund B", data: [0, 1] }),
    ]);
  });
});
