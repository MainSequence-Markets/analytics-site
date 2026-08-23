import {
  normalizeTabularFrameSource,
  type TabularFrameSourceV1,
} from "@dev-mainsequence/command-center-sdk/contracts";
import { z } from "zod";

export const TabularFrameSchema = z.unknown().transform((value, context): TabularFrameSourceV1 => {
  const frame = normalizeTabularFrameSource(value);
  if (frame) return frame;
  context.addIssue({
    code: "custom",
    message: "Expected a core.tabular_frame@v1 payload",
  });
  return z.NEVER;
});

export type TabularFrame = TabularFrameSourceV1;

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
