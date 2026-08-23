import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { CurveShapeControls } from "./curve-shape-controls";
import type { CurveBump } from "@/lib/curves/curve-shapes";

const ROWS = [
  { curve_identifier: "CURVE_A", key_rate_key: "365", key_rate_label: "1Y", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.08, shockable: true },
  { curve_identifier: "CURVE_A", key_rate_key: "1825", key_rate_label: "5Y", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.09, shockable: true },
  { curve_identifier: "CURVE_B", key_rate_key: "365", key_rate_label: "1Y", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.075, shockable: true },
  { curve_identifier: "CURVE_B", key_rate_key: "1825", key_rate_label: "5Y", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.085, shockable: true },
];

describe("Shock Studio multi-curve controls", () => {
  it("controls parallel and shape components independently for every curve", () => {
    const onCurveBumpChange = vi.fn();
    function Harness() {
      const [bumps, setBumps] = useState<Record<string, CurveBump>>({
        CURVE_A: { parallel_bp: 5, keyrate_bp: { "365": -10, "1825": 10 } },
        CURVE_B: { parallel_bp: -7, keyrate_bp: {} },
      });
      return (
        <CurveShapeControls
          curves={[
            { identifier: "CURVE_A", label: "Curve A" },
            { identifier: "CURVE_B", label: "Curve B" },
          ]}
          rows={ROWS}
          bumps={bumps}
          onCurveBumpChange={(curve, bump) => {
            onCurveBumpChange(curve, bump);
            setBumps((current) => ({ ...current, [curve]: bump }));
          }}
        />
      );
    }
    render(<Harness />);

    expect(screen.getByLabelText("Curve A parallel bump")).not.toBeNull();
    expect(screen.getByLabelText("Curve B parallel bump")).not.toBeNull();

    fireEvent.change(screen.getByLabelText("Curve A parallel bump"), {
      target: { value: "20" },
    });
    expect(onCurveBumpChange).toHaveBeenLastCalledWith("CURVE_A", {
      parallel_bp: 20,
      keyrate_bp: { "365": -10, "1825": 10 },
    });

    fireEvent.change(screen.getByLabelText("Curve B shape preset"), {
      target: { value: "bear-steepener" },
    });
    expect(onCurveBumpChange).toHaveBeenLastCalledWith("CURVE_B", {
      parallel_bp: -7,
      keyrate_bp: { "365": 0, "1825": 25 },
    });

    fireEvent.change(screen.getByLabelText("Curve B shape magnitude bp"), {
      target: { value: "30" },
    });
    expect(onCurveBumpChange).toHaveBeenLastCalledWith("CURVE_B", {
      parallel_bp: -7,
      keyrate_bp: { "365": 0, "1825": 30 },
    });

    fireEvent.change(screen.getByLabelText("Curve B shape preset"), {
      target: { value: "bear-flattener" },
    });
    expect(onCurveBumpChange).toHaveBeenLastCalledWith("CURVE_B", {
      parallel_bp: -7,
      keyrate_bp: { "365": 30, "1825": 0 },
    });
    expect(screen.queryByRole("button", { name: "Apply" })).toBeNull();
  });

  it("reports dragged precision changes as custom instead of a stale named preset", () => {
    const view = render(
      <CurveShapeControls
        curves={[{ identifier: "CURVE_A", label: "Curve A" }]}
        rows={ROWS}
        bumps={{
          CURVE_A: { parallel_bp: 0, keyrate_bp: { "365": 0, "1000": 12, "1825": 25 } },
        }}
        onCurveBumpChange={vi.fn()}
      />,
    );

    const shape = view.container.querySelector<HTMLSelectElement>(
      '[aria-label="Curve A shape preset"]',
    );
    expect(shape?.value).toBe("custom");
    expect(view.container.textContent).toContain("Custom · 3/2 anchors");
  });
});
