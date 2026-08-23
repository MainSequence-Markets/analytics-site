import { describe, expect, it } from "vitest";

import {
  DEFAULT_QUICK_WINDOWS,
  boundSeriesToWindow,
  formatQuickValue,
  quickChangeTone,
  requireBoundedQuickWindows,
  resolveQuickWindow,
  type QuickMetric,
} from "./types";

describe("quick analytics contracts", () => {
  it("defaults to a finite 90-day window and exposes no unbounded option", () => {
    expect(resolveQuickWindow(DEFAULT_QUICK_WINDOWS).days).toBe(90);
    expect(DEFAULT_QUICK_WINDOWS.map((window) => window.label)).toEqual(["30D", "90D", "180D", "1Y"]);
    expect(DEFAULT_QUICK_WINDOWS.every((window) => Number.isInteger(window.days) && window.days > 0)).toBe(true);
    expect(() => requireBoundedQuickWindows([{ id: "all", label: "All", days: 0 }])).toThrow(/finite positive day count/i);
  });

  it("bounds supplied observations relative to the latest actual timestamp", () => {
    const bounded = boundSeriesToWindow([{
      id: "equity",
      label: "Equity",
      points: [
        { time: "2025-01-01", value: 90 },
        { time: "2026-05-01", value: 100 },
        { time: "2026-07-18", value: 110 },
      ],
    }], { id: "90d", label: "90D", days: 90 });

    expect(bounded[0].points.map((point) => point.time)).toEqual(["2026-05-01", "2026-07-18"]);
  });

  it("formats and tones changes according to metric semantics", () => {
    const equity: QuickMetric = { id: "price", label: "Price", unit: "currency", currency: "USD", decimals: 2, favorableDirection: "higher" };
    const yieldMetric: QuickMetric = { id: "yield", label: "Yield", unit: "basis-points", decimals: 1, favorableDirection: "lower" };

    expect(formatQuickValue(2.5, equity, true)).toBe("+$2.50");
    expect(formatQuickValue(-12, yieldMetric, true)).toBe("-12.0 bp");
    expect(quickChangeTone(2.5, equity)).toBe("favorable");
    expect(quickChangeTone(12, yieldMetric)).toBe("adverse");
  });
});
