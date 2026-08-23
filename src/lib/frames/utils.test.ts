import { describe, expect, it } from "vitest";

import type { TabularFrame } from "@/lib/api/types";

import { frameMetricMap, frameToCsv } from "./utils";

const frame: TabularFrame = {
  status: "ready",
  columns: ["metric", "value"],
  rows: [
    { metric: "complete", value: 12 },
    { metric: "blocked", value: 2 },
  ],
};

describe("tabular frame utilities", () => {
  it("indexes metric rows", () => {
    expect(frameMetricMap(frame)).toEqual({ complete: 12, blocked: 2 });
  });

  it("exports frame rows in declared column order", () => {
    expect(frameToCsv(frame)).toContain('"metric","value"\n"complete","12"');
  });
});
