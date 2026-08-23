import { z } from "zod";

import { TabularFrameSchema, type TabularFrame } from "@/lib/api/types";

export const MexicoUSSpreadResponseSchema = z.object({
  status: z.literal("ready"),
  provider: z.literal("valmer"),
  valuation_date: z.string(),
  window: z.enum(["1y", "3y", "5y"]),
  benchmarks: TabularFrameSchema,
  yield_history: TabularFrameSchema,
  spread_history: TabularFrameSchema,
  policy_history: TabularFrameSchema,
  statistics: TabularFrameSchema,
  source_status: TabularFrameSchema,
});

export type MexicoUSSpreadResponse = z.infer<typeof MexicoUSSpreadResponseSchema>;
export type MexicoUSSpreadWindow = MexicoUSSpreadResponse["window"];

export type MexicoUSBenchmark = {
  tenor: string;
  mBondIdentifier: string;
  mBondSeries: string;
  mBondMaturityDate: string;
  mBondYieldPercent: number | null;
  treasuryIdentifier: string;
  treasuryYieldPercent: number | null;
  commonDate: string;
  spreadBp: number | null;
  status: string;
};

export type MexicoUSSpreadStatistic = {
  tenor: string;
  status: string;
  observationCount: number;
  currentBp: number | null;
  meanBp: number | null;
  stdBp: number | null;
  zScore: number | null;
  targetBp: number | null;
  stopBp: number | null;
  minimumBp: number | null;
  maximumBp: number | null;
  state: string;
  action: string;
  conviction: number;
};

export type TimeSeriesDefinition = {
  name: string;
  data: Array<[string, number]>;
};

export type PolicySnapshot = {
  date: string;
  banxicoRatePercent: number;
  fedRatePercent: number;
  differentialBp: number;
};

export function mexicoUSBenchmarks(frame: TabularFrame): MexicoUSBenchmark[] {
  return frame.rows.flatMap((row) => {
    const tenor = text(row.target_tenor);
    const mBondIdentifier = text(row.m_bond_identifier);
    const treasuryIdentifier = text(row.treasury_identifier);
    if (!tenor || !mBondIdentifier || !treasuryIdentifier) return [];
    return [{
      tenor,
      mBondIdentifier,
      mBondSeries: text(row.m_bond_series) || mBondIdentifier,
      mBondMaturityDate: text(row.m_bond_maturity_date),
      mBondYieldPercent: numeric(row.m_bond_yield_percent),
      treasuryIdentifier,
      treasuryYieldPercent: numeric(row.treasury_yield_percent),
      commonDate: text(row.common_date),
      spreadBp: numeric(row.spread_bp),
      status: text(row.status),
    }];
  });
}

export function mexicoUSStatistics(frame: TabularFrame): MexicoUSSpreadStatistic[] {
  return frame.rows.flatMap((row) => {
    const tenor = text(row.target_tenor);
    if (!tenor) return [];
    return [{
      tenor,
      status: text(row.status),
      observationCount: numeric(row.observation_count) ?? 0,
      currentBp: numeric(row.current_bp),
      meanBp: numeric(row.mean_bp),
      stdBp: numeric(row.std_bp),
      zScore: numeric(row.z_score),
      targetBp: numeric(row.target_bp),
      stopBp: numeric(row.stop_bp),
      minimumBp: numeric(row.minimum_bp),
      maximumBp: numeric(row.maximum_bp),
      state: text(row.state),
      action: text(row.action),
      conviction: numeric(row.conviction) ?? 0,
    }];
  });
}

export function mexicoUSSpreadSeries(frame: TabularFrame): TimeSeriesDefinition[] {
  return groupedSeries(frame, "target_tenor", "spread_bp", (name) => `${name} spread`);
}

export function mexicoUSYieldSeries(frame: TabularFrame): TimeSeriesDefinition[] {
  const grouped = new Map<string, Array<[string, number]>>();
  for (const row of frame.rows) {
    const tenor = text(row.target_tenor);
    const date = text(row.time_index);
    const mBondYield = numeric(row.m_bond_yield_percent);
    const treasuryYield = numeric(row.treasury_yield_percent);
    if (!tenor || !date) continue;
    appendPoint(grouped, `MX ${tenor}`, date, mBondYield);
    appendPoint(grouped, `US ${tenor}`, date, treasuryYield);
  }
  return seriesFromGroups(grouped);
}

export function policyRateSeries(frame: TabularFrame): TimeSeriesDefinition[] {
  const grouped = new Map<string, Array<[string, number]>>();
  for (const row of frame.rows) {
    const date = text(row.time_index);
    if (!date) continue;
    appendPoint(grouped, "Banxico target", date, numeric(row.banxico_rate_percent));
    appendPoint(grouped, "Fed upper bound", date, numeric(row.fed_rate_percent));
  }
  return seriesFromGroups(grouped);
}

export function policyDifferentialSeries(frame: TabularFrame): TimeSeriesDefinition[] {
  return groupedSeries(
    frame,
    "banxico_identifier",
    "policy_differential_bp",
    () => "Policy differential",
  );
}

export function latestPolicySnapshot(frame: TabularFrame): PolicySnapshot | null {
  const rows = frame.rows.flatMap((row) => {
    const date = text(row.time_index);
    const banxicoRatePercent = numeric(row.banxico_rate_percent);
    const fedRatePercent = numeric(row.fed_rate_percent);
    const differentialBp = numeric(row.policy_differential_bp);
    if (!date || banxicoRatePercent == null || fedRatePercent == null || differentialBp == null) {
      return [];
    }
    return [{ date, banxicoRatePercent, fedRatePercent, differentialBp }];
  });
  return rows.sort((left, right) => left.date.localeCompare(right.date)).at(-1) ?? null;
}

function groupedSeries(
  frame: TabularFrame,
  groupField: string,
  valueField: string,
  label: (name: string) => string,
): TimeSeriesDefinition[] {
  const grouped = new Map<string, Array<[string, number]>>();
  for (const row of frame.rows) {
    const group = text(row[groupField]);
    const date = text(row.time_index);
    const value = numeric(row[valueField]);
    if (!group || !date || value == null) continue;
    appendPoint(grouped, label(group), date, value);
  }
  return seriesFromGroups(grouped);
}

function appendPoint(
  grouped: Map<string, Array<[string, number]>>,
  name: string,
  date: string,
  value: number | null,
) {
  if (value == null) return;
  const points = grouped.get(name) ?? [];
  points.push([date, value]);
  grouped.set(name, points);
}

function seriesFromGroups(
  grouped: Map<string, Array<[string, number]>>,
): TimeSeriesDefinition[] {
  return [...grouped.entries()].map(([name, data]) => ({
    name,
    data: data.sort(([left], [right]) => left.localeCompare(right)),
  }));
}

function text(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function numeric(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
