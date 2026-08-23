import type {
  CurveResolutionSummary,
  CurveScenarioResponse,
  TabularFrame,
} from "@/lib/api/types";
import { frameRows } from "@/lib/frames/utils";

export type CurveResolutionPresentation = {
  tone: "neutral" | "success" | "warning" | "danger";
  title: string;
  message: string;
  showEmptyState: boolean;
};

export function curveResolutionPresentation(
  response: CurveScenarioResponse | undefined,
): CurveResolutionPresentation | null {
  if (!response) return null;
  const summary = response.resolution ?? inferResolution(response);
  if (summary.state === "ready") {
    return {
      tone: "success",
      title: "Curve universe ready",
      message: summary.message,
      showEmptyState: false,
    };
  }
  if (summary.state === "partial") {
    return {
      tone: "warning",
      title: "Curve universe partially resolved",
      message: summary.message,
      showEmptyState: false,
    };
  }
  if (summary.state === "blocked") {
    return {
      tone: "danger",
      title: "Curve universe could not be resolved",
      message: summary.message,
      showEmptyState: true,
    };
  }
  return {
    tone: "neutral",
    title: "No curve required by the selected positions",
    message: summary.message,
    showEmptyState: true,
  };
}

export function curveResolutionMetrics(
  response: CurveScenarioResponse | undefined,
  registeredCurveCount: number,
): Record<string, number> {
  const summary = response?.resolution ?? (response ? inferResolution(response) : undefined);
  return {
    registered_curves_loaded: registeredCurveCount,
    source_positions: summary?.source_position_count ?? 0,
    curve_requirements: summary?.requirement_count ?? 0,
    resolved_curves: summary?.resolved_curve_count ?? 0,
    unresolved_requirements: summary?.unresolved_requirement_count ?? 0,
    resolution_errors: summary?.error_count ?? 0,
  };
}

export function pricingErrorMessage(frame: TabularFrame | undefined): string | null {
  const messages = frameRows(frame)
    .map((row) => String(row.message ?? row.error ?? "").trim())
    .filter(Boolean);
  return messages.length ? [...new Set(messages)].join(" · ") : frame?.error ?? null;
}

function inferResolution(response: CurveScenarioResponse): CurveResolutionSummary {
  const universeRows = frameRows(response.frames.curve_universe);
  const requirementRows = frameRows(response.frames.curve_requirements);
  const errorRows = frameRows(response.frames.pricing_errors);
  if (universeRows.length) {
    const curveErrorRows = universeRows.filter(
      (row) => String(row.status ?? "ready").toLowerCase() !== "ready",
    );
    const hasErrors = errorRows.length > 0 || curveErrorRows.length > 0;
    return {
      state: hasErrors ? "partial" : "ready",
      source_position_count: 0,
      requirement_count: requirementRows.length,
      resolved_curve_count: new Set(
        universeRows
          .filter((row) => String(row.status ?? "ready").toLowerCase() === "ready")
          .map((row) => String(row.curve_identifier ?? ""))
          .filter(Boolean),
      ).size,
      unresolved_requirement_count: requirementRows.filter(
        (row) => String(row.status ?? "") !== "ready",
      ).length,
      error_count: errorRows.length + curveErrorRows.length,
      warning_count: 0,
      message: hasErrors
        ? curveErrorRows.length
          ? "Some registered curves could not be resolved; available construction nodes remain usable."
          : "Some portfolio curve requirements could not be resolved."
        : "Portfolio and supplemental curves resolved successfully.",
    };
  }
  const errorMessage = pricingErrorMessage(response.frames.pricing_errors);
  if (response.status === "error" || errorMessage || requirementRows.length) {
    return {
      state: "blocked",
      source_position_count: 0,
      requirement_count: requirementRows.length,
      resolved_curve_count: 0,
      unresolved_requirement_count: requirementRows.length,
      error_count: Math.max(errorRows.length, 1),
      warning_count: 0,
      message: errorMessage ?? "Portfolio curve requirements could not be resolved.",
    };
  }
  return {
    state: "not_required",
    source_position_count: 0,
    requirement_count: 0,
    resolved_curve_count: 0,
    unresolved_requirement_count: 0,
    error_count: 0,
    warning_count: 0,
    message:
      "The selected positions do not require a pricing curve. Registered curves can still be added as supplemental analysis curves.",
  };
}
