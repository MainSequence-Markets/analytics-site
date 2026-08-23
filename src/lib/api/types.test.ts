import { describe, expect, it } from "vitest";

import { TabularFrameSchema } from "./types";

describe("TabularFrameSchema", () => {
  it("normalizes the canonical Command Center tabular-frame contract", () => {
    const frame = TabularFrameSchema.parse({
      schema_: "TabularFrameResponse",
      status: "ready",
      error: null,
      columns: ["time_index", "value"],
      rows: [{ time_index: "2026-08-21T00:00:00Z", value: 12.5 }],
      fields: [
        { key: "time_index", label: "Time", type: "datetime", nullable: false },
        { key: "value", label: "Value", type: "number", nullable: true },
      ],
      meta: {
        tableVisuals: {
          columns: { value: { format: "number", decimals: 2 } },
        },
      },
      source: {
        kind: "api",
        id: "portfolio-snapshot",
        label: "Portfolio snapshot",
        context: { operation_id: "portfolio-snapshot" },
      },
    });

    expect(frame).toMatchObject({
      status: "ready",
      columns: ["time_index", "value"],
      rows: [{ time_index: "2026-08-21T00:00:00Z", value: 12.5 }],
      fields: [
        { key: "time_index", type: "datetime" },
        { key: "value", type: "number", nullable: true },
      ],
      meta: {
        tableVisuals: {
          columns: { value: { format: "number", decimals: 2 } },
        },
      },
      source: {
        kind: "api",
        id: "portfolio-snapshot",
        context: { operation_id: "portfolio-snapshot" },
      },
    });
  });

  it("rejects values that do not implement the canonical frame shape", () => {
    expect(() => TabularFrameSchema.parse({ status: "ready" })).toThrow();
  });

  it("normalizes non-canonical status values", () => {
    expect(
      TabularFrameSchema.parse({
        status: "complete",
        columns: ["value"],
        rows: [{ value: 1 }],
      }).status,
    ).toBe("ready");
  });
});
