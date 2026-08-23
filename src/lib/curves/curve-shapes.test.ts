import { describe, expect, it } from "vitest";

import {
  curveShapeBump,
  curveShapeState,
  curveShockNodes,
  interpolateKeyRateBp,
  setCurveBumpAnchor,
  totalCurveBumpBp,
} from "./curve-shapes";

const rows = [
  node(30, 0.08),
  node(365, 0.085),
  node(1825, 0.09),
  node(3650, 0.095),
];
const nodes = curveShockNodes(rows, "MXN_GOVT");

describe("curve shape shocks", () => {
  it("matches the runtime interpolation and flat endpoint extrapolation", () => {
    const anchors = { "365": -20, "3650": 40 };
    expect(interpolateKeyRateBp(30, anchors)).toBe(-20);
    expect(interpolateKeyRateBp(365, anchors)).toBe(-20);
    expect(interpolateKeyRateBp(2007.5, anchors)).toBeCloseTo(10);
    expect(interpolateKeyRateBp(3650, anchors)).toBe(40);
    expect(interpolateKeyRateBp(7300, anchors)).toBe(40);
  });

  it("adds the parallel shock to the interpolated key-rate shock", () => {
    expect(totalCurveBumpBp(1825, {
      parallel_bp: 10,
      keyrate_bp: { "365": -20, "3650": 40 },
    })).toBeCloseTo(16.6666667);
  });

  it("builds explicit two-anchor steepeners and flatteners", () => {
    expect(curveShapeBump("bear-steepener", 25, nodes)).toEqual({
      parallel_bp: 0,
      keyrate_bp: { "30": 0, "3650": 25 },
    });
    expect(curveShapeBump("bull-flattener", 25, nodes)).toEqual({
      parallel_bp: 0,
      keyrate_bp: { "30": 0, "3650": -25 },
    });
    expect(curveShapeState(
      { parallel_bp: 10, keyrate_bp: { "30": 0, "3650": 25 } },
      nodes,
    )).toEqual({ preset: "bear-steepener", magnitudeBp: 25 });
  });

  it("classifies node edits from the canonical bump instead of retaining stale preset state", () => {
    expect(curveShapeState(
      { parallel_bp: 0, keyrate_bp: { "30": 0, "1825": 12, "3650": 25 } },
      nodes,
    )).toEqual({ preset: "custom", magnitudeBp: 25 });
    expect(curveShapeState(
      { parallel_bp: -10, keyrate_bp: {} },
      nodes,
    )).toEqual({ preset: "none", magnitudeBp: null });
  });

  it("turns any dragged persisted node into an exact day-keyed anchor", () => {
    expect(setCurveBumpAnchor(
      { parallel_bp: 10, keyrate_bp: { "30": 0, "3650": 25 } },
      nodes[2],
      17,
    )).toEqual({
      parallel_bp: 10,
      keyrate_bp: { "30": 0, "1825": 7, "3650": 25 },
    });
  });

  it("only exposes explicit shockable key-rate rows as draggable nodes", () => {
    const extracted = curveShockNodes([
      ...rows,
      { ...node(7300, 0.1), shockable: false },
      { ...node(7301, 0.1), plot_panel: "price" },
      { ...node(7302, 0.1), key_rate_key: null },
    ], "MXN_GOVT");
    expect(extracted.map((value) => value.key)).toEqual(["30", "365", "1825", "3650"]);
  });
});

function node(days: number, value: number): Record<string, unknown> {
  return {
    curve_identifier: "MXN_GOVT",
    key_rate_key: String(days),
    key_rate_label: `${days}D`,
    years_to_maturity: days / 365,
    plot_panel: "key_rate",
    plot_value: value,
    shockable: true,
  };
}
