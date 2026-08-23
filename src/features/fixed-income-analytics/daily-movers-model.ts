import type { TabularFrame } from "@/lib/api/types";

export type DailyMoverDirection = "Increase" | "Decrease";
export type DailyMoverMetric = "Yield" | "Spread";
export type DailyMoverSegment = "All" | "Government" | "Corporate";
export type DailyMoverView = "top" | "security-type";
export type DailyMoverDisplayMode = "table" | "treemap";

export type DailyMoverRow = {
  assetIdentifier: string;
  securityType: string;
  issuer: string;
  series: string;
  name: string;
  marketSegment: "Government" | "Corporate";
  rateType: "Fixed" | "Floating";
  metric: DailyMoverMetric;
  previousValue: number;
  currentValue: number;
  deltaBp: number;
  deltaPercent: number | null;
  direction: DailyMoverDirection;
  rankAll: number;
  rankSegment: number;
  rankSecurityType: number;
};

export type DailyMoverTreemapNode = {
  name: string;
  value?: number;
  assetIdentifier?: string;
  direction?: DailyMoverDirection;
  metric?: DailyMoverMetric;
  marketSegment?: DailyMoverRow["marketSegment"];
  securityType?: string;
  issuer?: string;
  previousValue?: number;
  currentValue?: number;
  deltaBp?: number;
  deltaPercent?: number | null;
  rank?: number;
};

export type DailyMoverTreemapSection = {
  key: string;
  title: string;
  note: string;
  metric: DailyMoverMetric;
  rateType: DailyMoverRow["rateType"];
  data: DailyMoverTreemapNode[];
};

export type DailyMoverBoardBucket = {
  key: string;
  title: string;
  note: string;
  rateType: DailyMoverRow["rateType"];
  direction: DailyMoverDirection;
  rows: DailyMoverRow[];
};

export type DailyMoverBoardSection = {
  key: DailyMoverRow["marketSegment"];
  title: string;
  rows: number;
  buckets: DailyMoverBoardBucket[];
};

export function dailyMoverRows(frame: TabularFrame | undefined): DailyMoverRow[] {
  if (!frame) return [];
  return frame.rows.flatMap((row) => {
    const assetIdentifier = textValue(row.asset_identifier);
    const metric = textValue(row.metric);
    const direction = textValue(row.direction);
    const marketSegment = textValue(row.market_segment);
    const rateType = textValue(row.rate_type);
    const previousValue = numberValue(row.previous_value);
    const currentValue = numberValue(row.current_value);
    const deltaBp = numberValue(row.delta_bp);
    const rankAll = numberValue(row.rank_all);
    const rankSegment = numberValue(row.rank_segment);
    const rankSecurityType = numberValue(row.rank_security_type);
    if (
      !assetIdentifier ||
      !isMetric(metric) ||
      !isDirection(direction) ||
      !isSegment(marketSegment) ||
      !isRateType(rateType) ||
      previousValue == null ||
      currentValue == null ||
      deltaBp == null ||
      rankAll == null ||
      rankSegment == null ||
      rankSecurityType == null
    ) {
      return [];
    }
    return [{
      assetIdentifier,
      securityType: textValue(row.security_type) || "Unclassified",
      issuer: textValue(row.issuer) || "Unknown issuer",
      series: textValue(row.series) || identifierSeries(assetIdentifier),
      name: textValue(row.name) || assetIdentifier,
      marketSegment,
      rateType,
      metric,
      previousValue,
      currentValue,
      deltaBp,
      deltaPercent: numberValue(row.delta_percent),
      direction,
      rankAll,
      rankSegment,
      rankSecurityType,
    }];
  });
}

export function selectDailyMoverUniverse(
  rows: DailyMoverRow[],
  filters: {
    segment: DailyMoverSegment;
    view: DailyMoverView;
    topN: number;
  },
): DailyMoverRow[] {
  return rows
    .filter((row) => {
      const rank = moverRank(row, filters.view, filters.segment);
      return (
        (filters.segment === "All" || row.marketSegment === filters.segment) &&
        rank <= filters.topN
      );
    })
    .sort((left, right) => (
      metricOrder(left.metric) - metricOrder(right.metric) ||
      directionOrder(left.direction) - directionOrder(right.direction) ||
      scopeOrder(left, right, filters.view) ||
      moverRank(left, filters.view, filters.segment) -
        moverRank(right, filters.view, filters.segment) ||
      left.assetIdentifier.localeCompare(right.assetIdentifier)
    ));
}

export function selectDailyMovers(
  rows: DailyMoverRow[],
  filters: {
    direction: DailyMoverDirection;
    metric: DailyMoverMetric;
    segment: DailyMoverSegment;
    view: DailyMoverView;
    topN: number;
  },
): DailyMoverRow[] {
  const selected = rows.filter((row) => {
    const rank = moverRank(row, filters.view, filters.segment);
    return (
      row.direction === filters.direction &&
      row.metric === filters.metric &&
      (filters.segment === "All" || row.marketSegment === filters.segment) &&
      rank <= filters.topN
    );
  });
  return selected.sort((left, right) => {
    if (filters.view === "security-type") {
      const typeOrder = left.securityType.localeCompare(right.securityType);
      if (typeOrder) return typeOrder;
    }
    return (
      moverRank(left, filters.view, filters.segment) -
        moverRank(right, filters.view, filters.segment) ||
      left.assetIdentifier.localeCompare(right.assetIdentifier)
    );
  });
}

export function dailyMoverBoardSections(
  rows: DailyMoverRow[],
  filters: {
    segment: DailyMoverSegment;
    view: DailyMoverView;
    topN: number;
  },
): DailyMoverBoardSection[] {
  const segments: DailyMoverRow["marketSegment"][] =
    filters.segment === "All" ? ["Government", "Corporate"] : [filters.segment];

  return segments.map((marketSegment) => {
    const segmentRows = rows.filter((row) => row.marketSegment === marketSegment);
    const buckets = boardBucketDefinitions.map((definition) => {
      const bucketRows = segmentRows
        .filter((row) => (
          row.rateType === definition.rateType &&
          row.direction === definition.direction &&
          boardRank(row, filters.view) <= filters.topN
        ))
        .sort((left, right) => (
          filters.view === "security-type"
            ? left.securityType.localeCompare(right.securityType) ||
              left.rankSecurityType - right.rankSecurityType
            : left.rankSegment - right.rankSegment
        ) || left.assetIdentifier.localeCompare(right.assetIdentifier));
      return {
        ...definition,
        key: `${marketSegment}-${definition.rateType}-${definition.direction}`,
        rows: bucketRows,
      };
    });
    return {
      key: marketSegment,
      title: marketSegment === "Government" ? "Government" : "Corporate & banking",
      rows: buckets.reduce((total, bucket) => total + bucket.rows.length, 0),
      buckets,
    };
  });
}

export function dailyMoverTreemapData(
  rows: DailyMoverRow[],
  filters: {
    segment: DailyMoverSegment;
    view: DailyMoverView;
  },
): DailyMoverTreemapSection[] {
  return orderedRateTypes.map((rateType) => {
    const sectionRows = rows
      .filter((row) => row.rateType === rateType)
      .sort((left, right) => (
        Math.abs(right.deltaBp) - Math.abs(left.deltaBp) ||
        left.assetIdentifier.localeCompare(right.assetIdentifier)
      ));
    const metric: DailyMoverMetric = rateType === "Fixed" ? "Yield" : "Spread";
    const increases = sectionRows.filter((row) => row.direction === "Increase").length;
    const decreases = sectionRows.length - increases;
    return {
      key: rateType,
      title: `${rateType}-rate instruments`,
      note: `${sectionRows.length} instruments · ${increases} increases · ${decreases} decreases · ${metric}`,
      metric,
      rateType,
      data: sectionRows.map((row) => ({
        name: row.assetIdentifier,
        value: Math.max(Math.abs(row.deltaBp), 0.0001),
        assetIdentifier: row.assetIdentifier,
        direction: row.direction,
        metric: row.metric,
        marketSegment: row.marketSegment,
        securityType: row.securityType,
        issuer: row.issuer,
        previousValue: row.previousValue,
        currentValue: row.currentValue,
        deltaBp: row.deltaBp,
        deltaPercent: row.deltaPercent,
        rank: moverRank(row, filters.view, filters.segment),
      })),
    };
  });
}

export function moverRank(
  row: DailyMoverRow,
  view: DailyMoverView,
  segment: DailyMoverSegment,
): number {
  if (view === "security-type") return row.rankSecurityType;
  return segment === "All" ? row.rankAll : row.rankSegment;
}

const orderedMetrics: DailyMoverMetric[] = ["Yield", "Spread"];
const orderedDirections: DailyMoverDirection[] = ["Increase", "Decrease"];
const orderedRateTypes: DailyMoverRow["rateType"][] = ["Fixed", "Floating"];
const boardBucketDefinitions: Array<Omit<DailyMoverBoardBucket, "key" | "rows">> = [
  {
    title: "Fixed Rate Up",
    note: "Yield moving higher",
    rateType: "Fixed",
    direction: "Increase",
  },
  {
    title: "Fixed Rate Down",
    note: "Yield moving lower",
    rateType: "Fixed",
    direction: "Decrease",
  },
  {
    title: "Spread Up",
    note: "Spread moving higher",
    rateType: "Floating",
    direction: "Increase",
  },
  {
    title: "Spread Down",
    note: "Spread moving lower",
    rateType: "Floating",
    direction: "Decrease",
  },
];

function metricOrder(metric: DailyMoverMetric): number {
  return orderedMetrics.indexOf(metric);
}

function directionOrder(direction: DailyMoverDirection): number {
  return orderedDirections.indexOf(direction);
}

function scopeOrder(left: DailyMoverRow, right: DailyMoverRow, view: DailyMoverView): number {
  const leftScope = view === "security-type" ? left.securityType : left.marketSegment;
  const rightScope = view === "security-type" ? right.securityType : right.marketSegment;
  return leftScope.localeCompare(rightScope);
}

function textValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function boardRank(row: DailyMoverRow, view: DailyMoverView): number {
  return view === "security-type" ? row.rankSecurityType : row.rankSegment;
}

function identifierSeries(assetIdentifier: string): string {
  return assetIdentifier.split("_").at(-1) ?? "";
}

function isDirection(value: string): value is DailyMoverDirection {
  return value === "Increase" || value === "Decrease";
}

function isMetric(value: string): value is DailyMoverMetric {
  return value === "Yield" || value === "Spread";
}

function isSegment(value: string): value is DailyMoverRow["marketSegment"] {
  return value === "Government" || value === "Corporate";
}

function isRateType(value: string): value is DailyMoverRow["rateType"] {
  return value === "Fixed" || value === "Floating";
}
