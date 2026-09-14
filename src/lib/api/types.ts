import { z } from "zod";

const TabularFrameFieldSchema = z.object({
  key: z.string().trim().min(1),
  label: z.string().optional(),
  description: z.string().nullable().optional(),
  type: z.enum([
    "string",
    "number",
    "integer",
    "boolean",
    "datetime",
    "date",
    "time",
    "json",
    "unknown",
  ]),
  nullable: z.boolean().optional(),
  nativeType: z.string().nullable().optional(),
  provenance: z.enum(["backend", "manual", "inferred", "derived"]).optional(),
  reason: z.string().nullable().optional(),
  derivedFrom: z.array(z.string()).optional(),
  warnings: z.array(z.string()).optional(),
});

const TabularFrameSourceSchema = z.object({
  kind: z.string().trim().min(1),
  id: z.union([z.string(), z.number()]).optional(),
  label: z.string().optional(),
  updatedAtMs: z.number().optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});

const RawTabularFrameSchema = z.object({
  status: z.string().optional(),
  error: z.string().nullable().optional(),
  columns: z.array(z.string()),
  rows: z.array(z.record(z.string(), z.unknown())),
  fields: z.array(TabularFrameFieldSchema).optional(),
  meta: z.record(z.string(), z.unknown()).optional(),
  source: TabularFrameSourceSchema.optional(),
});

export const TabularFrameSchema = RawTabularFrameSchema.transform((frame) => {
  const { error: rawError, ...rest } = frame;
  const error = rawError?.trim();
  return {
    ...rest,
    ...(error ? { error } : {}),
    status: normalizeTabularFrameStatus(frame.status, frame),
  };
});

export type TabularFrame = z.infer<typeof TabularFrameSchema>;

function normalizeTabularFrameStatus(
  status: string | undefined,
  frame: z.infer<typeof RawTabularFrameSchema>,
): "idle" | "loading" | "ready" | "error" {
  if (status === "idle" || status === "loading" || status === "ready" || status === "error") {
    return status;
  }
  if (frame.error?.trim()) return "error";
  if (frame.columns.length || frame.rows.length) return "ready";
  return "idle";
}

export type CompositeResponse = {
  status: "ready" | "error";
  frames: Record<string, TabularFrame>;
};

export type RuntimeStatus = "not_started" | "starting" | "ready" | "error";

export type RuntimeProgressStage = {
  key: "core" | "pricing";
  label: string;
  status: RuntimeStatus;
  detail: string;
  model_count: number;
  models: string[];
  elapsed_seconds?: number | null;
};

export type RuntimeStatusResponse = {
  status: RuntimeStatus;
  core_status: RuntimeStatus;
  message: string;
  elapsed_seconds?: number | null;
  stages: RuntimeProgressStage[];
};

export type PortfolioSnapshotSection =
  | "overview"
  | "holdings"
  | "performance"
  | "exposures"
  | "token_exposures"
  | "maturity_exposures"
  | "relative"
  | "diagnostics";

export type PortfolioSnapshotRequest = {
  group_uids: string[];
  portfolio_uids?: string[] | null;
  value_start?: string | null;
  value_end?: string | null;
  value_row_limit?: number;
  include_asset_detail?: boolean;
  sections?: PortfolioSnapshotSection[];
  tokens?: string[];
  match_mode?: "contains" | "delimited" | "prefix" | "regex";
  case_insensitive?: boolean;
  include_others?: boolean;
  bucket_days?: number[];
  valuation_date?: string | null;
  windows?: number[];
  top_n?: number;
  correlation_mode?: "returns" | "prices" | "corr";
  correlation_min_periods?: number;
  correlation_shape?: "long" | "matrix";
};

export type CurveScenarioResponse = CompositeResponse & {
  request_hash?: string | null;
  total_base_price?: number | null;
  total_scenario_price?: number | null;
  resolution?: CurveResolutionSummary | null;
};

export type CurveResolutionSummary = {
  state: "ready" | "partial" | "blocked" | "not_required";
  source_position_count: number;
  requirement_count: number;
  resolved_curve_count: number;
  unresolved_requirement_count: number;
  error_count: number;
  warning_count: number;
  message: string;
};

export type CurveScenarioSection =
  | "source_frame"
  | "valuation_inputs"
  | "curve_requirements"
  | "curve_universe"
  | "base_curve_nodes"
  | "bumped_curve_nodes"
  | "par_curve_points"
  | "effective_curve_dates"
  | "price_breakdown"
  | "scenario_price_breakdown"
  | "analytics_lines"
  | "analytics_totals"
  | "cashflows"
  | "line_impacts"
  | "portfolio_impacts"
  | "carry_impacts"
  | "pricing_errors";

export type CurveScenarioRequest = {
  group_uids: string[];
  portfolio_uids: string[] | null;
  portfolio_notional: number;
  valuation_date: string;
  market_data_set: string;
  scenario_name: string;
  curve_bumps: Record<string, { parallel_bp: number; keyrate_bp: Record<string, number> }>;
  curve_overrides: Record<string, string>;
  additional_curve_identifiers: string[];
  include_curve_nodes: boolean;
  include_par_curve: boolean;
  use_latest_curve_observation: boolean;
  carry_days: number;
  parallel_bp: number;
  key_rate_bp: Record<string, number>;
  sections?: CurveScenarioSection[];
};

export type SingleSecurityResponse = CompositeResponse & {
  total_base_price?: number | null;
  dirty_price_units_preview?: number | null;
  asset_detail: Record<string, unknown>;
  pricing_detail: Record<string, unknown>;
};
