import { describe, expect, it } from "vitest";

import type { TabularFrame } from "@/lib/api/types";

import {
  dailyMoverBoardSections,
  dailyMoverRows,
  dailyMoverTreemapData,
  selectDailyMoverUniverse,
  selectDailyMovers,
} from "./daily-movers-model";

describe("Daily Movers model", () => {
  it("parses canonical frame rows and applies independent ranking scopes", () => {
    const rows = dailyMoverRows(frame([
      mover("M_BONOS_1", "M", "Government", "Yield", "Increase", 1, 1, 1, 12),
      mover("91_CORP_1", "91", "Corporate", "Yield", "Increase", 2, 1, 1, 10),
      mover("91_CORP_2", "91", "Corporate", "Yield", "Increase", 4, 2, 2, 8),
      mover("94_FLOAT_1", "94", "Corporate", "Spread", "Decrease", 1, 1, 1, -9),
    ]));

    expect(selectDailyMovers(rows, {
      direction: "Increase",
      metric: "Yield",
      segment: "All",
      view: "top",
      topN: 1,
    }).map((row) => row.assetIdentifier)).toEqual(["M_BONOS_1"]);

    expect(selectDailyMovers(rows, {
      direction: "Increase",
      metric: "Yield",
      segment: "Corporate",
      view: "top",
      topN: 1,
    }).map((row) => row.assetIdentifier)).toEqual(["91_CORP_1"]);

    expect(selectDailyMovers(rows, {
      direction: "Decrease",
      metric: "Spread",
      segment: "Corporate",
      view: "security-type",
      topN: 1,
    }).map((row) => row.assetIdentifier)).toEqual(["94_FLOAT_1"]);
  });

  it("drops malformed rows instead of displaying an invalid instrument", () => {
    const rows = dailyMoverRows(frame([{ asset_identifier: "missing-fields" }]));
    expect(rows).toEqual([]);
  });

  it("builds one selected universe for table and treemap display modes", () => {
    const rows = dailyMoverRows(frame([
      mover("M_BONOS_UP", "M", "Government", "Yield", "Increase", 1, 1, 1, 12),
      mover("M_BONOS_DOWN", "M", "Government", "Yield", "Decrease", 1, 1, 1, -9),
      mover("LD_BONDESD_DOWN", "LD", "Government", "Spread", "Decrease", 1, 1, 1, -4),
      mover("91_CORP_UP", "91", "Corporate", "Yield", "Increase", 1, 1, 1, 11),
    ]));

    const selected = selectDailyMoverUniverse(rows, {
      segment: "Government",
      view: "top",
      topN: 10,
    });
    const board = dailyMoverBoardSections(rows, {
      segment: "Government",
      view: "top",
      topN: 10,
    });
    const treemap = dailyMoverTreemapData(selected, { segment: "Government", view: "top" });

    expect(selected.map((row) => row.assetIdentifier)).toEqual([
      "M_BONOS_UP",
      "M_BONOS_DOWN",
      "LD_BONDESD_DOWN",
    ]);
    expect(board).toHaveLength(1);
    expect(board[0].title).toBe("Government");
    expect(board[0].buckets.map((bucket) => ({
      title: bucket.title,
      rows: bucket.rows.map((row) => row.assetIdentifier),
    }))).toEqual([
      { title: "Fixed Rate Up", rows: ["M_BONOS_UP"] },
      { title: "Fixed Rate Down", rows: ["M_BONOS_DOWN"] },
      { title: "Spread Up", rows: [] },
      { title: "Spread Down", rows: ["LD_BONDESD_DOWN"] },
    ]);
    expect(treemap.map((section) => section.title)).toEqual([
      "Fixed-rate instruments",
      "Floating-rate instruments",
    ]);
    expect(treemap[0].data).toEqual([
      expect.objectContaining({
        assetIdentifier: "M_BONOS_UP",
        value: 12,
        deltaBp: 12,
        direction: "Increase",
      }),
      expect.objectContaining({
        assetIdentifier: "M_BONOS_DOWN",
        value: 9,
        deltaBp: -9,
        direction: "Decrease",
      }),
    ]);
    expect(treemap[1].data[0]).toMatchObject({
      assetIdentifier: "LD_BONDESD_DOWN",
      value: 4,
      deltaBp: -4,
      direction: "Decrease",
    });
  });

  it("builds independent Government and Corporate table boards", () => {
    const rows = dailyMoverRows(frame([
      mover("M_BONOS_UP", "M", "Government", "Yield", "Increase", 1, 1, 1, 12),
      mover("91_CORP_UP", "91", "Corporate", "Yield", "Increase", 2, 1, 1, 11),
      mover("94_FLOAT_DOWN", "94", "Corporate", "Spread", "Decrease", 3, 1, 1, -8),
    ]));

    const sections = dailyMoverBoardSections(rows, {
      segment: "All",
      view: "top",
      topN: 10,
    });

    expect(sections.map((section) => ({ key: section.key, rows: section.rows }))).toEqual([
      { key: "Government", rows: 1 },
      { key: "Corporate", rows: 2 },
    ]);
    expect(sections[1].buckets[0].rows[0]).toMatchObject({
      assetIdentifier: "91_CORP_UP",
      series: "UP",
    });
  });
});

function frame(rows: Array<Record<string, unknown>>): TabularFrame {
  return {
    status: "ready",
    columns: Object.keys(rows[0] ?? {}),
    rows,
  };
}

function mover(
  assetIdentifier: string,
  securityType: string,
  marketSegment: "Government" | "Corporate",
  metric: "Yield" | "Spread",
  direction: "Increase" | "Decrease",
  rankAll: number,
  rankSegment: number,
  rankSecurityType: number,
  deltaBp: number,
): Record<string, unknown> {
  return {
    asset_identifier: assetIdentifier,
    security_type: securityType,
    issuer: marketSegment === "Government" ? "BONOS" : "ACME",
    series: assetIdentifier.split("_").at(-1),
    name: assetIdentifier,
    market_segment: marketSegment,
    rate_type: metric === "Yield" ? "Fixed" : "Floating",
    metric,
    previous_value: 8,
    current_value: 8 + deltaBp / 100,
    delta_bp: deltaBp,
    delta_percent: deltaBp / 8,
    direction,
    rank_all: rankAll,
    rank_segment: rankSegment,
    rank_security_type: rankSecurityType,
  };
}
