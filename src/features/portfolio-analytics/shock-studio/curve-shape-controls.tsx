import { MoveVertical, RotateCcw, X } from "lucide-react";

import {
  curveShapeBump,
  curveShockNodes,
  curveShapeState,
  normalizeCurveBump,
  removeCurveBumpAnchor,
  setCurveBumpAnchor,
  totalCurveBumpBp,
  type CurveBump,
  type CurveShapeCommandPreset,
} from "@/lib/curves/curve-shapes";

type CurveChoice = {
  identifier: string;
  label: string;
};

const SHAPES: Array<{ preset: CurveShapeCommandPreset; label: string }> = [
  { preset: "bear-steepener", label: "Bear steepener" },
  { preset: "bull-steepener", label: "Bull steepener" },
  { preset: "bear-flattener", label: "Bear flattener" },
  { preset: "bull-flattener", label: "Bull flattener" },
  { preset: "belly-up", label: "Belly sell-off" },
];

export function CurveShapeControls({
  curves,
  rows,
  bumps,
  onCurveBumpChange,
}: {
  curves: CurveChoice[];
  rows: Record<string, unknown>[];
  bumps: Record<string, CurveBump>;
  onCurveBumpChange: (curveIdentifier: string, bump: CurveBump) => void;
}) {
  return (
    <div className="curve-shape-editor">
      <div className="curve-drag-instruction">
        <MoveVertical size={15} />
        <span>
          This chart is the scenario source of truth. Every control updates it immediately; drag
          any highlighted node for a custom shape. Maturity stays fixed.
        </span>
      </div>

      <div className="curve-control-list" aria-label="Curve shock controls">
        {curves.map((curve) => {
          const nodes = curveShockNodes(rows, curve.identifier);
          const bump = normalizeCurveBump(bumps[curve.identifier]);
          const shapeState = curveShapeState(bump, nodes);
          const selectedShape = shapeState.preset;
          const magnitude = shapeState.magnitudeBp ?? 25;
          const explicitAnchorCount = Object.keys(bump.keyrate_bp).length;
          const shapeIsPreset = selectedShape !== "none" && selectedShape !== "custom";
          const applyShape = (
            preset: CurveShapeCommandPreset,
            magnitudeBp: number,
          ) => {
            const shape = curveShapeBump(preset, magnitudeBp, nodes);
            onCurveBumpChange(curve.identifier, {
              parallel_bp: bump.parallel_bp,
              keyrate_bp: shape.keyrate_bp,
            });
          };
          return (
            <div className="curve-control-row" key={curve.identifier}>
              <div className="curve-control-identity">
                <strong title={curve.label}>{curve.label}</strong>
                <code>{curve.identifier}</code>
                <span>{curveShapeLabel(bump, nodes)} · {explicitAnchorCount}/{nodes.length} anchors</span>
              </div>

              <div className="curve-parallel-control">
                <label htmlFor={`parallel-range:${curve.identifier}`}>Parallel</label>
                <input
                  id={`parallel-range:${curve.identifier}`}
                  aria-label={`${curve.label} parallel bump`}
                  type="range"
                  min={-250}
                  max={250}
                  step={1}
                  value={bump.parallel_bp}
                  onChange={(event) => onCurveBumpChange(curve.identifier, {
                    ...bump,
                    parallel_bp: Number(event.target.value),
                  })}
                />
                <span className="curve-bp-input">
                  <input
                    className="input"
                    aria-label={`${curve.label} parallel bump bp`}
                    type="number"
                    min={-10_000}
                    max={10_000}
                    step={1}
                    value={bump.parallel_bp}
                    onChange={(event) => onCurveBumpChange(curve.identifier, {
                      ...bump,
                      parallel_bp: Number(event.target.value) || 0,
                    })}
                  />
                  <span>bp</span>
                </span>
              </div>

              <div className="curve-shape-command">
                <label htmlFor={`shape:${curve.identifier}`}>Shape · live</label>
                <select
                  id={`shape:${curve.identifier}`}
                  aria-label={`${curve.label} shape preset`}
                  className="select"
                  value={selectedShape}
                  disabled={nodes.length < 2}
                  onChange={(event) => {
                    const preset = event.target.value;
                    if (preset === "none") {
                      onCurveBumpChange(curve.identifier, { ...bump, keyrate_bp: {} });
                      return;
                    }
                    if (preset !== "custom") {
                      applyShape(preset as CurveShapeCommandPreset, magnitude);
                    }
                  }}
                >
                  <option value="none">No shape</option>
                  {selectedShape === "custom" && <option value="custom">Custom nodes</option>}
                  {SHAPES.map(({ preset, label }) => (
                    <option
                      value={preset}
                      key={preset}
                      disabled={preset === "belly-up" && nodes.length < 3}
                    >
                      {label}
                    </option>
                  ))}
                </select>
                <span className="curve-bp-input is-shape">
                  <input
                    className="input"
                    aria-label={`${curve.label} shape magnitude bp`}
                    type="number"
                    min={1}
                    max={10_000}
                    step={1}
                    value={magnitude}
                    disabled={!shapeIsPreset}
                    title={shapeIsPreset
                      ? "Changing magnitude updates the chart immediately"
                      : "Select a named shape to control its magnitude"}
                    onChange={(event) => applyShape(
                      selectedShape as CurveShapeCommandPreset,
                      Math.max(1, Number(event.target.value) || 1),
                    )}
                  />
                  <span>bp</span>
                </span>
              </div>

              <div className="curve-control-actions">
                <button
                  className="curve-shape-preset"
                  disabled={!explicitAnchorCount}
                  onClick={() => onCurveBumpChange(curve.identifier, {
                    ...bump,
                    keyrate_bp: {},
                  })}
                >
                  Clear shape
                </button>
                <button
                  className="curve-shape-preset is-reset"
                  disabled={!explicitAnchorCount && bump.parallel_bp === 0}
                  onClick={() => onCurveBumpChange(curve.identifier, {
                    parallel_bp: 0,
                    keyrate_bp: {},
                  })}
                >
                  <RotateCcw size={13} /> Reset
                </button>
              </div>

              <details className="curve-anchor-editor">
                <summary>Precision nodes · {nodes.length}</summary>
                <div className="curve-anchor-grid">
                  {nodes.map((node, index) => {
                    const anchored = Object.prototype.hasOwnProperty.call(
                      bump.keyrate_bp,
                      node.key,
                    );
                    return (
                      <label className="field curve-anchor-field" key={`${node.key}:${index}`}>
                        <span>
                          <span>{node.label}</span>
                          {anchored && (
                            <button
                              type="button"
                              aria-label={`Remove ${curve.label} ${node.label} anchor`}
                              onClick={() => onCurveBumpChange(
                                curve.identifier,
                                removeCurveBumpAnchor(bump, node.key),
                              )}
                            >
                              <X size={11} /> anchor
                            </button>
                          )}
                        </span>
                        <input
                          className="input"
                          type="number"
                          step={1}
                          value={Number(totalCurveBumpBp(node.days, bump).toFixed(2))}
                          onChange={(event) => onCurveBumpChange(
                            curve.identifier,
                            setCurveBumpAnchor(bump, node, Number(event.target.value) || 0),
                          )}
                        />
                      </label>
                    );
                  })}
                </div>
              </details>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function curveShapeLabel(
  bump: CurveBump,
  nodes: ReturnType<typeof curveShockNodes> = [],
): string {
  if (nodes.length) {
    const state = curveShapeState(bump, nodes);
    const suffix = bump.parallel_bp === 0
      ? ""
      : ` · parallel ${bump.parallel_bp > 0 ? "+" : ""}${bump.parallel_bp}bp`;
    if (state.preset === "none") return suffix ? suffix.slice(3) : "Base";
    if (state.preset === "custom") return `Custom${suffix}`;
    const label = SHAPES.find(({ preset }) => preset === state.preset)?.label ?? "Custom";
    return `${label}${suffix}`;
  }
  const anchors = Object.entries(bump.keyrate_bp)
    .map(([key, value]) => [Number(key), value] as const)
    .sort(([left], [right]) => left - right);
  if (!anchors.length) {
    if (bump.parallel_bp > 0) return `Parallel +${bump.parallel_bp}bp`;
    if (bump.parallel_bp < 0) return `Parallel ${bump.parallel_bp}bp`;
    return "Base";
  }
  const suffix = bump.parallel_bp === 0
    ? ""
    : ` · parallel ${bump.parallel_bp > 0 ? "+" : ""}${bump.parallel_bp}bp`;
  if (anchors.length === 2) {
    const short = anchors[0][1];
    const long = anchors[1][1];
    if (short === 0 && long > 0) return `Bear steepener${suffix}`;
    if (short < 0 && long === 0) return `Bull steepener${suffix}`;
    if (short > 0 && long === 0) return `Bear flattener${suffix}`;
    if (short === 0 && long < 0) return `Bull flattener${suffix}`;
  }
  if (
    anchors.length === 3 &&
    anchors[0][1] === 0 &&
    anchors[1][1] > 0 &&
    anchors[2][1] === 0
  ) return `Belly sell-off${suffix}`;
  return `Custom${suffix}`;
}
