import { describe, expect, it } from "vitest";

import type { CurveScenarioResponse, TabularFrame } from "@/lib/api/types";

import {
  curveResolutionPresentation,
  pricingErrorMessage,
} from "./curve-resolution";

describe("Shock Studio curve resolution presentation", () => {
  it("never describes a pricing failure as an absence of curves", () => {
    const response: CurveScenarioResponse = {
      status: "error",
      resolution: {
        state: "blocked",
        source_position_count: 0,
        requirement_count: 0,
        resolved_curve_count: 0,
        unresolved_requirement_count: 0,
        error_count: 1,
        warning_count: 0,
        message: "selected portfolios did not return latest weight rows",
      },
      frames: {
        pricing_errors: frame([
          { stage: "position_source", message: "selected portfolios did not return latest weight rows" },
        ]),
      },
    };

    expect(curveResolutionPresentation(response)).toEqual({
      tone: "danger",
      title: "Curve universe could not be resolved",
      message: "selected portfolios did not return latest weight rows",
      showEmptyState: true,
    });
  });

  it("uses a precise no-requirement state after successful resolution", () => {
    const response: CurveScenarioResponse = {
      status: "ready",
      resolution: {
        state: "not_required",
        source_position_count: 3,
        requirement_count: 0,
        resolved_curve_count: 0,
        unresolved_requirement_count: 0,
        error_count: 0,
        warning_count: 0,
        message: "The selected positions do not require a pricing curve.",
      },
      frames: {},
    };

    expect(curveResolutionPresentation(response)?.title).toBe(
      "No curve required by the selected positions",
    );
  });

  it("reports a partial universe when one registered curve is unavailable", () => {
    const response: CurveScenarioResponse = {
      status: "ready",
      resolution: null,
      frames: {
        curve_universe: frame([
          { curve_identifier: "MXN_GOVT", status: "ready" },
          { curve_identifier: "USD_SOFR", status: "error" },
        ]),
      },
    };

    expect(curveResolutionPresentation(response)).toEqual({
      tone: "warning",
      title: "Curve universe partially resolved",
      message:
        "Some registered curves could not be resolved; available construction nodes remain usable.",
      showEmptyState: false,
    });
  });

  it("extracts backend pricing diagnostics", () => {
    expect(
      pricingErrorMessage(
        frame([
          { message: "missing curve binding" },
          { message: "missing curve binding" },
          { message: "missing observation" },
        ]),
      ),
    ).toBe("missing curve binding · missing observation");
  });
});

function frame(rows: Record<string, unknown>[]): TabularFrame {
  return {
    status: "ready",
    columns: rows.length ? Object.keys(rows[0]) : [],
    rows,
  };
}
