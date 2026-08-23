import { describe, expect, it } from "vitest";

import { buildCurveKeyNodePanels } from "./curve-key-nodes-chart";
import { curveShapeBump, curveShockNodes } from "@/lib/curves/curve-shapes";

describe("Main Sequence curve key-node chart conversion", () => {
  it("does not coerce a missing key-node value into a fake zero", () => {
    const panels = buildCurveKeyNodePanels(
      [
        {
          curve_identifier: "CURVE_A",
          instrument_type: "overnight_indexed_swap",
          years_to_maturity: 1,
          plot_panel: "key_rate",
          plot_value: null,
          plot_unit: "decimal",
        },
        {
          curve_identifier: "CURVE_A",
          instrument_type: "overnight_indexed_swap",
          years_to_maturity: 2,
          plot_panel: "key_rate",
          plot_value: 0.0825,
          plot_unit: "decimal",
        },
      ],
      [],
    );

    expect(panels).toHaveLength(1);
    expect(panels[0].rows).toHaveLength(1);
    expect(panels[0].rows[0]._value).toBe(0.0825);
  });

  it("keeps heterogeneous construction quotes in separate panels", () => {
    const panels = buildCurveKeyNodePanels(
      [
        { curve_identifier: "XCCY", years_to_maturity: 0, plot_panel: "fx_spot", plot_value: 18.25, plot_unit: "mxn_per_usd" },
        { curve_identifier: "XCCY", years_to_maturity: 1, plot_panel: "fx_forward_points", plot_value: 0.08, plot_unit: "mxn_per_usd" },
        { curve_identifier: "XCCY", years_to_maturity: 2, plot_panel: "basis_spread", plot_value: 0.0012, plot_unit: "decimal" },
      ],
      [],
    );

    expect(panels.map((panel) => panel.panel).sort()).toEqual([
      "basis_spread",
      "fx_forward_points",
      "fx_spot",
    ]);
  });

  it("adds scenario observations only for nodes with an applied key-rate bump", () => {
    const panels = buildCurveKeyNodePanels(
      [{ curve_identifier: "TIIE", years_to_maturity: 2, plot_panel: "key_rate", plot_value: 0.08, plot_unit: "decimal" }],
      [
        { curve_identifier: "TIIE", years_to_maturity: 2, plot_panel: "key_rate", plot_value: 0.0825, plot_unit: "decimal", bump_bp: 25 },
        { curve_identifier: "TIIE", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.09, plot_unit: "decimal", bump_bp: 0 },
      ],
    );

    expect(panels[0].rows.map((row) => row._leg)).toEqual(["Base", "Scenario"]);
  });

  it("plots every yield curve in one shared chart", () => {
    const panels = buildCurveKeyNodePanels(
      [
        { curve_identifier: "MXN_GOVT", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.081 },
        { curve_identifier: "MXN_GOVT", years_to_maturity: 2, plot_panel: "key_rate", plot_value: 0.083 },
        { curve_identifier: "TIIE", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.075 },
        { curve_identifier: "TIIE", years_to_maturity: 2, plot_panel: "key_rate", plot_value: 0.077 },
      ],
      [],
      ["#111111", "#222222"],
    );

    expect(panels).toHaveLength(1);
    expect(panels[0].curveCount).toBe(2);
    expect(panels[0].option.series).toEqual([
      expect.objectContaining({ name: "MXN_GOVT" }),
      expect.objectContaining({ name: "TIIE" }),
    ]);
  });

  it("never creates a construction-price panel for the curve chart", () => {
    const panels = buildCurveKeyNodePanels(
      [
        { curve_identifier: "MXN_GOVT", years_to_maturity: 1, plot_panel: "price", plot_value: 9.75, plot_unit: "price_per_10" },
        { curve_identifier: "MXN_GOVT", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.081, plot_unit: "decimal" },
      ],
      [],
    );

    expect(panels).toHaveLength(1);
    expect(panels[0].panel).toBe("key_rate");
    expect(panels[0].rows[0]._value).toBe(0.081);
  });

  it("renders a continuous line through persisted nodes instead of scatter-only stems", () => {
    const panels = buildCurveKeyNodePanels(
      [
        { curve_identifier: "TIIE", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.09 },
        { curve_identifier: "TIIE", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.08 },
        { curve_identifier: "TIIE", years_to_maturity: 2, plot_panel: "key_rate", plot_value: 0.085 },
      ],
      [],
    );

    const series = panels[0].option.series as Array<{
      type: string;
      showSymbol: boolean;
      label: { show: boolean };
      data: Array<{ value: [number, number] }>;
    }>;
    expect(series).toHaveLength(1);
    expect(series[0].type).toBe("line");
    expect(series[0].showSymbol).toBe(true);
    expect(series[0].label.show).toBe(false);
    expect(series[0].data.map((point) => point.value[0])).toEqual([1, 2, 5]);
  });

  it("previews an interpolated curve shape locally from exact day-keyed anchors", () => {
    const panels = buildCurveKeyNodePanels(
      [
        { curve_identifier: "TIIE", key_rate_key: "365", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.08, shockable: true },
        { curve_identifier: "TIIE", key_rate_key: "1095", years_to_maturity: 3, plot_panel: "key_rate", plot_value: 0.085, shockable: true },
        { curve_identifier: "TIIE", key_rate_key: "1825", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.09, shockable: true },
      ],
      [],
      ["#111111"],
      {
        editableCurves: ["TIIE"],
        curveBumps: {
          TIIE: { parallel_bp: 0, keyrate_bp: { "365": -20, "1825": 20 } },
        },
      },
    );

    const series = panels[0].option.series as Array<{
      name: string;
      data: Array<{ value: [number, number]; node: { bump_bp?: number } }>;
    }>;
    const scenario = series.find((value) => value.name === "TIIE");
    expect(scenario?.data.map((point) => point.node.bump_bp)).toEqual([-20, 0, 20]);
    expect(scenario?.data.map((point) => point.value[1])).toEqual([0.078, 0.085, 0.092]);
  });

  it("previews every editable curve simultaneously without dimming either curve", () => {
    const panels = buildCurveKeyNodePanels(
      [
        { curve_identifier: "MXN_GOVT", key_rate_key: "365", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.08, shockable: true },
        { curve_identifier: "MXN_GOVT", key_rate_key: "1825", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.09, shockable: true },
        { curve_identifier: "TIIE", key_rate_key: "365", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.075, shockable: true },
        { curve_identifier: "TIIE", key_rate_key: "1825", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.085, shockable: true },
      ],
      [],
      ["#111111", "#222222"],
      {
        editableCurves: ["MXN_GOVT", "TIIE"],
        curveBumps: {
          MXN_GOVT: { parallel_bp: 10, keyrate_bp: {} },
          TIIE: { parallel_bp: -5, keyrate_bp: { "365": 0, "1825": 15 } },
        },
      },
    );

    const series = panels[0].option.series as Array<{
      name: string;
      lineStyle: { opacity: number };
      symbolSize: number;
      data: Array<{ node: { bump_bp?: number } }>;
    }>;
    const govtScenario = series.find((value) => value.name === "MXN_GOVT");
    const tiieScenario = series.find((value) => value.name === "TIIE");
    expect(govtScenario?.data.map((point) => point.node.bump_bp)).toEqual([10, 10]);
    expect(tiieScenario?.data.map((point) => point.node.bump_bp)).toEqual([-5, 10]);
    expect(govtScenario?.lineStyle.opacity).toBe(1);
    expect(tiieScenario?.lineStyle.opacity).toBe(1);
    expect(govtScenario?.symbolSize).toBe(4);
    expect(tiieScenario?.symbolSize).toBe(4);
  });

  it("renders named shape-controller shocks as the visible curve for every curve", () => {
    const baseRows = [
      { curve_identifier: "CURVE_A", key_rate_key: "365", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.08, shockable: true },
      { curve_identifier: "CURVE_A", key_rate_key: "1825", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.09, shockable: true },
      { curve_identifier: "CURVE_B", key_rate_key: "365", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.075, shockable: true },
      { curve_identifier: "CURVE_B", key_rate_key: "1825", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.085, shockable: true },
    ];
    const panels = buildCurveKeyNodePanels(baseRows, [], ["#111111", "#222222"], {
      editableCurves: ["CURVE_A", "CURVE_B"],
      curveBumps: {
        CURVE_A: curveShapeBump(
          "bear-steepener",
          30,
          curveShockNodes(baseRows, "CURVE_A"),
        ),
        CURVE_B: {
          ...curveShapeBump(
            "bear-flattener",
            20,
            curveShockNodes(baseRows, "CURVE_B"),
          ),
          parallel_bp: -5,
        },
      },
    });

    const series = panels[0].option.series as Array<{
      name: string;
      data: Array<{ node: { bump_bp?: number } }>;
    }>;
    expect(series.find(({ name }) => name === "CURVE_A")?.data.map(
      ({ node }) => node.bump_bp,
    )).toEqual([0, 30]);
    expect(series.find(({ name }) => name === "CURVE_B")?.data.map(
      ({ node }) => node.bump_bp,
    )).toEqual([15, -5]);
  });

  it("plots actual portfolio instrument yields at maturity against their shocked curve", () => {
    const panels = buildCurveKeyNodePanels(
      [
        { curve_identifier: "CURVE_A", effective_curve_date: "2026-01-01", key_rate_key: "365", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.08, shockable: true },
        { curve_identifier: "CURVE_A", effective_curve_date: "2026-01-01", key_rate_key: "1825", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.10, shockable: true },
      ],
      [],
      ["#123456"],
      {
        editableCurves: ["CURVE_A"],
        curveBumps: { CURVE_A: { parallel_bp: 10, keyrate_bp: {} } },
        instrumentRows: [
          {
            status: "ready",
            curve_identifier: "CURVE_A",
            portfolio_uid: "portfolio-1",
            portfolio_name: "Government Fund",
            asset_identifier: "M_BONOS_311127",
            asset_name: "M Bono 2031",
            instrument_type: "FixedRateBond",
            instrument_maturity_date: "2029-01-01",
            instrument_yield: 0.0875,
            instrument_yield_unit: "decimal",
            instrument_yield_source: "valmer_vector.yield_rate",
            instrument_yield_as_of: "2026-12-31",
            instrument_yield_status: "available",
            yield_curve_spread_bp: -42,
            role_key: "z_spread_base",
            index_identifier: "M_BONOS",
          },
          {
            status: "ready",
            curve_identifier: "UNRELATED",
            asset_identifier: "IGNORE_ME",
            instrument_maturity_date: "2029-01-01",
            instrument_yield: 0.05,
            instrument_yield_unit: "decimal",
            instrument_yield_status: "available",
          },
        ],
      },
    );

    const series = panels[0].option.series as Array<{
      name: string;
      type: string;
      symbol: string;
      symbolSize: number;
      data: Array<{
        value: [number, number];
        node: Record<string, unknown>;
      }>;
    }>;
    const instruments = series.find(
      (value) => value.name === "CURVE_A · Instrument yields",
    );
    expect(instruments).toMatchObject({ type: "scatter", symbol: "diamond", symbolSize: 8 });
    expect(instruments?.data).toHaveLength(1);
    expect(instruments?.data[0].value[0]).toBeCloseTo(1096 / 365, 6);
    expect(instruments?.data[0].value[1]).toBeCloseTo(0.0875, 6);
    const instrumentNode = instruments?.data[0].node;
    expect(instrumentNode).toMatchObject({
      asset_identifier: "M_BONOS_311127",
      pricing_roles: "z_spread_base",
      index_identifiers: "M_BONOS",
      bump_bp: 10,
    });
    expect(Number(instrumentNode?.curve_value)).toBeCloseTo(0.0910137, 6);
    expect(Number(instrumentNode?.yield_curve_spread_bp)).toBe(-42);
  });

  it("does not fabricate portfolio yield markers when the quote is missing", () => {
    const panels = buildCurveKeyNodePanels(
      [
        { curve_identifier: "CURVE_A", effective_curve_date: "2026-01-01", years_to_maturity: 1, plot_panel: "key_rate", plot_value: 0.08 },
        { curve_identifier: "CURVE_A", effective_curve_date: "2026-01-01", years_to_maturity: 5, plot_panel: "key_rate", plot_value: 0.10 },
      ],
      [],
      ["#123456"],
      {
        instrumentRows: [{
          status: "ready",
          curve_identifier: "CURVE_A",
          asset_identifier: "MISSING_YIELD",
          instrument_maturity_date: "2029-01-01",
          instrument_yield: null,
          instrument_yield_status: "missing",
        }],
      },
    );

    const series = panels[0].option.series as Array<{ name: string }>;
    expect(series.some(({ name }) => name.includes("Instrument yields"))).toBe(false);
  });
});
