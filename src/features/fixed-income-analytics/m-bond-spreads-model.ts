import { z } from "zod";

import { TabularFrameSchema, type TabularFrame } from "@/lib/api/types";

export const MBondSpreadsResponseSchema = z.object({
  status: z.literal("ready"),
  provider: z.literal("valmer"),
  valuation_date: z.string(),
  window: z.enum(["1y", "3y", "5y"]),
  benchmarks: TabularFrameSchema,
  yield_history: TabularFrameSchema,
  spread_history: TabularFrameSchema,
  statistics: TabularFrameSchema,
  source_status: TabularFrameSchema,
});

export type MBondSpreadsResponse = z.infer<typeof MBondSpreadsResponseSchema>;
export type MBondSpreadWindow = MBondSpreadsResponse["window"];

export type MBondBenchmarkRow = {
  targetTenor: string;
  assetIdentifier: string;
  series: string;
  name: string;
  maturityDate: string;
  remainingYears: number;
  tenorDistanceDays: number;
  yieldRate: number;
  selectionMethod: string;
};

export type MBondSpreadStatistic = {
  spread: string;
  formula: string;
  status: string;
  observationCount: number;
  currentBp: number | null;
  meanBp: number | null;
  stdBp: number | null;
  zScore: number | null;
  targetBp: number | null;
  stopBp: number | null;
  minimumBp: number | null;
  minimumDate: string;
  maximumBp: number | null;
  maximumDate: string;
  state: string;
  action: string;
  conviction: number;
};

export type TimeSeriesDefinition = {
  name: string;
  data: Array<[string, number]>;
};

export function mBondBenchmarkRows(frame: TabularFrame): MBondBenchmarkRow[] {
  return frame.rows.flatMap((row) => {
    const targetTenor = text(row.target_tenor);
    const assetIdentifier = text(row.asset_identifier);
    const yieldRate = numeric(row.yield_rate);
    const remainingYears = numeric(row.remaining_years);
    const tenorDistanceDays = numeric(row.tenor_distance_days);
    if (!targetTenor || !assetIdentifier || yieldRate == null || remainingYears == null || tenorDistanceDays == null) {
      return [];
    }
    return [{
      targetTenor,
      assetIdentifier,
      series: text(row.series),
      name: text(row.name) || assetIdentifier,
      maturityDate: text(row.maturity_date),
      remainingYears,
      tenorDistanceDays,
      yieldRate,
      selectionMethod: text(row.selection_method),
    }];
  });
}

export function mBondSpreadStatistics(frame: TabularFrame): MBondSpreadStatistic[] {
  return frame.rows.flatMap((row) => {
    const spread = text(row.spread);
    if (!spread) return [];
    return [{
      spread,
      formula: text(row.formula),
      status: text(row.status),
      observationCount: numeric(row.observation_count) ?? 0,
      currentBp: numeric(row.current_bp),
      meanBp: numeric(row.mean_bp),
      stdBp: numeric(row.std_bp),
      zScore: numeric(row.z_score),
      targetBp: numeric(row.target_bp),
      stopBp: numeric(row.stop_bp),
      minimumBp: numeric(row.minimum_bp),
      minimumDate: text(row.minimum_date),
      maximumBp: numeric(row.maximum_bp),
      maximumDate: text(row.maximum_date),
      state: text(row.state),
      action: text(row.action),
      conviction: numeric(row.conviction) ?? 0,
    }];
  });
}

export function mBondYieldSeries(frame: TabularFrame): TimeSeriesDefinition[] {
  return groupedTimeSeries(frame, "target_tenor", "yield_rate");
}

export function mBondSpreadSeries(frame: TabularFrame): TimeSeriesDefinition[] {
  return groupedTimeSeries(frame, "spread", "spread_bp");
}

function groupedTimeSeries(
  frame: TabularFrame,
  nameField: string,
  valueField: string,
): TimeSeriesDefinition[] {
  const grouped = new Map<string, Array<[string, number]>>();
  for (const row of frame.rows) {
    const name = text(row[nameField]);
    const date = text(row.time_index);
    const value = numeric(row[valueField]);
    if (!name || !date || value == null) continue;
    const values = grouped.get(name) ?? [];
    values.push([date, value]);
    grouped.set(name, values);
  }
  return [...grouped.entries()].map(([name, data]) => ({
    name,
    data: data.sort(([left], [right]) => left.localeCompare(right)),
  }));
}

function text(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function numeric(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
