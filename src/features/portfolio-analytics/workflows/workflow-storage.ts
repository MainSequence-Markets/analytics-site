import type {
  CurveResolutionSummary,
  TabularFrame,
} from "@/lib/api/types";

export const ANALYSIS_WORKFLOWS = [
  "overview",
  "holdings",
  "performance",
  "exposures",
  "relative",
  "diagnostics",
  "shock-studio",
] as const;

export type AnalysisWorkflow = (typeof ANALYSIS_WORKFLOWS)[number];
export type PersistedWorkflowStatus = "partial" | "ready" | "error";

export type WorkflowSelection = {
  groupUids: string[];
  portfolioUids: string[];
};

export type CurveResultSummary = {
  responseStatus: "ready" | "error";
  requestHash?: string | null;
  totalBasePrice?: number | null;
  totalScenarioPrice?: number | null;
  resolution?: CurveResolutionSummary | null;
};

export type WorkflowCacheRecord = {
  schemaVersion: 6;
  workflow: AnalysisWorkflow;
  selection: WorkflowSelection;
  inputs: Record<string, unknown>;
  status: PersistedWorkflowStatus;
  completedStages: string[];
  frames: Record<string, TabularFrame>;
  curveSummary?: CurveResultSummary;
  error?: string;
  savedAt: string;
};

const WORKFLOW_STORAGE_KEYS: Record<AnalysisWorkflow, string> = {
  overview: "analytics-workspace:v1:workflow:portfolio-overview",
  holdings: "analytics-workspace:v1:workflow:portfolio-holdings",
  performance: "analytics-workspace:v1:workflow:portfolio-performance",
  exposures: "analytics-workspace:v1:workflow:portfolio-exposures",
  relative: "analytics-workspace:v1:workflow:portfolio-relative",
  diagnostics: "analytics-workspace:v1:workflow:portfolio-diagnostics",
  "shock-studio": "analytics-workspace:v1:workflow:shock-studio",
};

export function workflowStorageKey(workflow: AnalysisWorkflow): string {
  return WORKFLOW_STORAGE_KEYS[workflow];
}

export function readWorkflowRecord(
  workflow: AnalysisWorkflow,
  selection: WorkflowSelection,
): { record?: WorkflowCacheRecord; error?: Error } {
  if (typeof window === "undefined") return {};
  const key = workflowStorageKey(workflow);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<WorkflowCacheRecord>;
    if (
      parsed.schemaVersion !== 6 ||
      parsed.workflow !== workflow ||
      !parsed.selection ||
      !sameWorkflowSelection(parsed.selection, selection) ||
      !parsed.frames ||
      !Array.isArray(parsed.completedStages) ||
      (parsed.status !== "partial" &&
        parsed.status !== "ready" &&
        parsed.status !== "error")
    ) {
      window.localStorage.removeItem(key);
      return {};
    }
    return { record: parsed as WorkflowCacheRecord };
  } catch (error) {
    return { error: normalizeError(error) };
  }
}

export function writeWorkflowRecord(record: WorkflowCacheRecord): Error | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    window.localStorage.setItem(workflowStorageKey(record.workflow), JSON.stringify(record));
    return undefined;
  } catch (error) {
    return normalizeError(error);
  }
}

export function clearWorkflowRecord(workflow: AnalysisWorkflow): Error | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    window.localStorage.removeItem(workflowStorageKey(workflow));
    return undefined;
  } catch (error) {
    return normalizeError(error);
  }
}

export function normalizeWorkflowSelection(selection: {
  groupUids: string[];
  portfolioUids: string[];
}): WorkflowSelection | null {
  const groupUids = [...new Set(selection.groupUids.map((value) => value.trim()).filter(Boolean))]
    .sort();
  if (!groupUids.length) return null;
  return {
    groupUids,
    portfolioUids: [...new Set(selection.portfolioUids.map((value) => value.trim()).filter(Boolean))]
      .sort(),
  };
}

export function sameWorkflowSelection(
  left: WorkflowSelection,
  right: WorkflowSelection,
): boolean {
  return (
    left.groupUids.length === right.groupUids.length &&
    left.groupUids.every((value, index) => value === right.groupUids[index]) &&
    left.portfolioUids.length === right.portfolioUids.length &&
    left.portfolioUids.every((value, index) => value === right.portfolioUids[index])
  );
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
