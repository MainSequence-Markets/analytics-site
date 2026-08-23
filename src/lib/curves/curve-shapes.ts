export type CurveBump = {
  parallel_bp: number;
  keyrate_bp: Record<string, number>;
};

export type CurveShapePreset =
  | "parallel-up"
  | "parallel-down"
  | "bear-steepener"
  | "bull-steepener"
  | "bear-flattener"
  | "bull-flattener"
  | "belly-up";

export type CurveShapeCommandPreset = Exclude<
  CurveShapePreset,
  "parallel-up" | "parallel-down"
>;

export type CurveShapeState = {
  preset: CurveShapeCommandPreset | "none" | "custom";
  magnitudeBp: number | null;
};

export type CurveShockNode = {
  curveIdentifier: string;
  key: string;
  days: number;
  years: number;
  baseValue: number;
  label: string;
  row: Record<string, unknown>;
};

export const EMPTY_CURVE_BUMP: CurveBump = {
  parallel_bp: 0,
  keyrate_bp: {},
};

/** Match msm_pricing CurveBumpSpec: linear interpolation with flat endpoints. */
export function interpolateKeyRateBp(
  days: number,
  keyrateBp: Record<string, number>,
): number {
  const points = Object.entries(keyrateBp)
    .map(([key, value]) => [Number(key), Number(value)] as const)
    .filter(([key, value]) => key > 0 && Number.isFinite(key) && Number.isFinite(value))
    .sort(([left], [right]) => left - right);
  if (!points.length) return 0;
  if (days <= points[0][0]) return points[0][1];
  if (days >= points.at(-1)![0]) return points.at(-1)![1];
  for (let index = 0; index < points.length - 1; index += 1) {
    const [leftDays, leftBp] = points[index];
    const [rightDays, rightBp] = points[index + 1];
    if (leftDays <= days && days <= rightDays) {
      const weight = (days - leftDays) / (rightDays - leftDays);
      return leftBp + weight * (rightBp - leftBp);
    }
  }
  return 0;
}

export function totalCurveBumpBp(days: number, bump?: CurveBump): number {
  if (!bump) return 0;
  return finiteNumber(bump.parallel_bp) + interpolateKeyRateBp(days, bump.keyrate_bp);
}

export function curveNodeDays(row: Record<string, unknown>): number | null {
  for (const key of ["key_rate_key", "tenor_days"]) {
    const value = finiteNumberOrNull(row[key]);
    if (value != null && value > 0) return Math.round(value);
  }
  return null;
}

export function curveShockNodes(
  rows: Record<string, unknown>[],
  curveIdentifier: string,
): CurveShockNode[] {
  return rows
    .flatMap((row) => {
      if (String(row.curve_identifier ?? "") !== curveIdentifier) return [];
      if (!isShockableCurveNode(row)) return [];
      const days = curveNodeDays(row);
      const years = finiteNumberOrNull(row.years_to_maturity);
      const baseValue = finiteNumberOrNull(row.plot_value);
      if (days == null || years == null || baseValue == null) return [];
      return [{
        curveIdentifier,
        key: String(days),
        days,
        years,
        baseValue,
        label: String(row.key_rate_label ?? row.tenor ?? `${days}D`),
        row,
      }];
    })
    .sort((left, right) => left.days - right.days);
}

export function curveShapeBump(
  preset: CurveShapePreset,
  magnitudeBp: number,
  nodes: CurveShockNode[],
): CurveBump {
  const magnitude = Math.abs(finiteNumber(magnitudeBp));
  if (preset === "parallel-up") return { parallel_bp: magnitude, keyrate_bp: {} };
  if (preset === "parallel-down") return { parallel_bp: -magnitude, keyrate_bp: {} };

  const anchors = uniqueDayNodes(nodes);
  if (anchors.length < 2) return { ...EMPTY_CURVE_BUMP, keyrate_bp: {} };
  const short = anchors[0];
  const long = anchors.at(-1)!;
  if (preset === "bear-steepener") {
    return anchorBump([[short, 0], [long, magnitude]]);
  }
  if (preset === "bull-steepener") {
    return anchorBump([[short, -magnitude], [long, 0]]);
  }
  if (preset === "bear-flattener") {
    return anchorBump([[short, magnitude], [long, 0]]);
  }
  if (preset === "bull-flattener") {
    return anchorBump([[short, 0], [long, -magnitude]]);
  }
  if (anchors.length < 3) return { ...EMPTY_CURVE_BUMP, keyrate_bp: {} };
  const middle = anchors[Math.floor((anchors.length - 1) / 2)];
  return anchorBump([[short, 0], [middle, magnitude], [long, 0]]);
}

/** Derive the visible control state from the canonical bump sent to the runtime. */
export function curveShapeState(
  bump: CurveBump | undefined,
  nodes: CurveShockNode[],
): CurveShapeState {
  const current = normalizeCurveBump(bump);
  const anchors = Object.entries(current.keyrate_bp)
    .map(([key, value]) => ({ key, days: Number(key), value }))
    .filter(({ days, value }) => days > 0 && Number.isFinite(days) && Number.isFinite(value))
    .sort((left, right) => left.days - right.days);
  if (!anchors.length) return { preset: "none", magnitudeBp: null };

  const curveNodes = uniqueDayNodes(nodes);
  if (curveNodes.length < 2) return customShapeState(anchors);
  const short = curveNodes[0];
  const long = curveNodes.at(-1)!;

  if (matchesShapeAnchors(anchors, [short.key, long.key])) {
    const [shortBp, longBp] = anchors.map(({ value }) => value);
    if (approximatelyZero(shortBp) && longBp > 0) {
      return { preset: "bear-steepener", magnitudeBp: longBp };
    }
    if (shortBp < 0 && approximatelyZero(longBp)) {
      return { preset: "bull-steepener", magnitudeBp: Math.abs(shortBp) };
    }
    if (shortBp > 0 && approximatelyZero(longBp)) {
      return { preset: "bear-flattener", magnitudeBp: shortBp };
    }
    if (approximatelyZero(shortBp) && longBp < 0) {
      return { preset: "bull-flattener", magnitudeBp: Math.abs(longBp) };
    }
  }

  if (curveNodes.length >= 3) {
    const middle = curveNodes[Math.floor((curveNodes.length - 1) / 2)];
    if (matchesShapeAnchors(anchors, [short.key, middle.key, long.key])) {
      const [shortBp, middleBp, longBp] = anchors.map(({ value }) => value);
      if (approximatelyZero(shortBp) && middleBp > 0 && approximatelyZero(longBp)) {
        return { preset: "belly-up", magnitudeBp: middleBp };
      }
    }
  }

  return customShapeState(anchors);
}

export function setCurveBumpAnchor(
  bump: CurveBump | undefined,
  node: CurveShockNode,
  desiredTotalBp: number,
): CurveBump {
  const current = normalizeCurveBump(bump);
  return {
    parallel_bp: current.parallel_bp,
    keyrate_bp: {
      ...current.keyrate_bp,
      [node.key]: finiteNumber(desiredTotalBp) - current.parallel_bp,
    },
  };
}

export function removeCurveBumpAnchor(
  bump: CurveBump | undefined,
  nodeKey: string,
): CurveBump {
  const current = normalizeCurveBump(bump);
  const keyrateBp = { ...current.keyrate_bp };
  delete keyrateBp[nodeKey];
  return { parallel_bp: current.parallel_bp, keyrate_bp: keyrateBp };
}

export function normalizeCurveBump(bump?: CurveBump): CurveBump {
  return {
    parallel_bp: finiteNumber(bump?.parallel_bp),
    keyrate_bp: Object.fromEntries(
      Object.entries(bump?.keyrate_bp ?? {})
        .map(([key, value]) => [String(Math.round(Number(key))), Number(value)] as const)
        .filter(([key, value]) => Number(key) > 0 && Number.isFinite(value)),
    ),
  };
}

export function isShockableCurveNode(row: Record<string, unknown>): boolean {
  const shockable = row.shockable === true || String(row.shockable).toLowerCase() === "true";
  return shockable && String(row.plot_panel ?? "") === "key_rate";
}

function uniqueDayNodes(nodes: CurveShockNode[]): CurveShockNode[] {
  return [...new Map(nodes.map((node) => [node.days, node])).values()].sort(
    (left, right) => left.days - right.days,
  );
}

function anchorBump(anchors: Array<[CurveShockNode, number]>): CurveBump {
  return {
    parallel_bp: 0,
    keyrate_bp: Object.fromEntries(anchors.map(([node, value]) => [node.key, value])),
  };
}

function matchesShapeAnchors(
  anchors: Array<{ key: string }>,
  expectedKeys: string[],
): boolean {
  return anchors.length === expectedKeys.length && anchors.every(
    (anchor, index) => anchor.key === expectedKeys[index],
  );
}

function customShapeState(
  anchors: Array<{ value: number }>,
): CurveShapeState {
  return {
    preset: "custom",
    magnitudeBp: Math.max(...anchors.map(({ value }) => Math.abs(value))),
  };
}

function approximatelyZero(value: number): boolean {
  return Math.abs(value) < 1e-9;
}

function finiteNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function finiteNumberOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
