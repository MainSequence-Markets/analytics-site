import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiPost } from "@/lib/api/client";
import {
  clearWorkspaceActivity,
  publishWorkspaceActivity,
} from "@/lib/activity/workspace-activity";
import type {
  CompositeResponse,
  CurveScenarioRequest,
  CurveScenarioResponse,
  PortfolioSnapshotRequest,
  PortfolioSnapshotSection,
  TabularFrame,
} from "@/lib/api/types";
import { frameRows } from "@/lib/frames/utils";
import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";
import {
  universeGroupUids,
  universePortfolioUids,
  type PortfolioUniverseSelection,
} from "@/lib/universe/model";

import {
  type PortfolioSnapshotOptions,
  CORE_SNAPSHOT_SECTIONS,
  defaultSnapshotOptions,
  snapshotBody,
} from "@/features/portfolio-analytics/api";
import { pricingApiPost, startSharedRuntimeWarmup } from "@/lib/runtime/markets-runtime";
import {
  ANALYSIS_WORKFLOWS,
  type AnalysisWorkflow,
  type CurveResultSummary,
  type WorkflowCacheRecord,
  type WorkflowSelection,
  normalizeWorkflowSelection,
  readWorkflowRecord,
  sameWorkflowSelection,
  writeWorkflowRecord,
} from "./workflow-storage";

export type WorkflowRuntimeStatus =
  | "idle"
  | "queued"
  | "loading"
  | "partial"
  | "ready"
  | "error";

export type AnalysisWorkflowState = {
  workflow: AnalysisWorkflow;
  selection: WorkflowSelection | null;
  inputs: Record<string, unknown>;
  status: WorkflowRuntimeStatus;
  completedStages: string[];
  pendingStages: string[];
  frames: Record<string, TabularFrame>;
  curveSummary?: CurveResultSummary;
  error: Error | null;
  stageErrors: Record<string, string>;
  source: "none" | "local-storage" | "network";
  savedAt?: string;
  activeStage?: string;
};

type WorkflowStateMap = Record<AnalysisWorkflow, AnalysisWorkflowState>;

type AnalysisWorkspaceContextValue = {
  workflows: WorkflowStateMap;
  scenarioResult?: CurveScenarioResponse;
  storageError: Error | null;
  refreshWorkflow: (
    workflow: Exclude<AnalysisWorkflow, "shock-studio">,
    inputs?: PortfolioSnapshotOptions,
  ) => Promise<void>;
  prepareShockStudio: (request: CurveScenarioRequest) => Promise<CurveScenarioResponse>;
  runCurveScenario: (request: CurveScenarioRequest) => Promise<CurveScenarioResponse>;
  refreshCurveYields: () => Promise<void>;
  saveShockStudioDraft: (request: CurveScenarioRequest) => void;
};

const AnalysisContext = createContext<AnalysisWorkspaceContextValue | null>(null);
export type AnalysisWorkspace = "portfolio-analytics" | "shock-studio";
const WORKSPACE_WORKFLOWS: Record<AnalysisWorkspace, AnalysisWorkflow[]> = {
  "portfolio-analytics": [
    "overview",
    "holdings",
    "performance",
    "exposures",
    "relative",
    "diagnostics",
  ],
  "shock-studio": ["shock-studio"],
};
const WORKFLOW_NAVIGATION: Record<AnalysisWorkflow, { label: string; href: string }> = {
  overview: { label: "Overview", href: "/portfolio-analytics/overview" },
  holdings: { label: "Holdings", href: "/portfolio-analytics/holdings" },
  performance: { label: "Performance", href: "/portfolio-analytics/performance" },
  exposures: { label: "Exposures", href: "/portfolio-analytics/exposures" },
  relative: { label: "Relative", href: "/portfolio-analytics/relative" },
  diagnostics: { label: "Diagnostics", href: "/portfolio-analytics/diagnostics" },
  "shock-studio": { label: "Shock Studio", href: "/portfolio-analytics/shock-studio" },
};

const CORE_WORKFLOWS: AnalysisWorkflow[] = [
  "overview",
  "holdings",
  "performance",
  "exposures",
  "relative",
  "diagnostics",
];
const PRICING_WORKFLOWS: AnalysisWorkflow[] = ["exposures", "diagnostics", "shock-studio"];
const SYSTEM_CURVE_FRAME_KEYS = new Set([
  "market_data_sets",
  "portfolio_curve_links",
  "selected_groups",
  "selected_portfolios",
  "latest_weights",
  "instrument_yields",
  "maturity_buckets",
  "missing_maturity_rows",
  "snapshot_errors",
]);
const CURVE_PREVIEW_FRAME_KEYS = new Set([
  "curve_universe",
  "curve_requirements",
  "base_curve_nodes",
  "bumped_curve_nodes",
]);

const REQUIRED_STAGES: Record<AnalysisWorkflow, string[]> = {
  overview: ["core"],
  holdings: ["core"],
  performance: ["core"],
  exposures: ["core", "pricing"],
  relative: ["core"],
  diagnostics: ["core", "pricing"],
  "shock-studio": ["market-data-sets", "portfolio-links", "curve-prepare", "pricing"],
};

const CORE_FRAME_KEYS: Record<Exclude<AnalysisWorkflow, "shock-studio">, string[]> = {
  overview: [
    "selected_groups",
    "selected_portfolios",
    "snapshot_errors",
  ],
  holdings: [
    "selected_groups",
    "selected_portfolios",
    "latest_weights",
    "snapshot_errors",
  ],
  performance: ["selected_groups", "selected_portfolios", "portfolio_values", "snapshot_errors"],
  exposures: ["selected_groups", "selected_portfolios", "weights_by_token", "snapshot_errors"],
  relative: [
    "selected_groups",
    "selected_portfolios",
    "portfolio_values",
    "rolling_leaders",
    "correlation",
    "snapshot_errors",
  ],
  diagnostics: ["selected_groups", "selected_portfolios", "snapshot_errors"],
};

const PRICING_FRAME_KEYS = [
  "selected_groups",
  "selected_portfolios",
  "latest_weights",
  "instrument_yields",
  "maturity_buckets",
  "missing_maturity_rows",
  "snapshot_errors",
];

export function AnalysisWorkflowProvider({
  children,
  workspace: workspaceId = "portfolio-analytics",
  universe,
}: {
  children: ReactNode;
  workspace?: AnalysisWorkspace;
  universe?: PortfolioUniverseSelection | null;
}) {
  const enabledWorkflows = WORKSPACE_WORKFLOWS[workspaceId];
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const selectedUniverse = universe === undefined ? activeUniverse : universe;
  const selected = useMemo(() => ({
    groupUids: universeGroupUids(selectedUniverse),
    portfolioUids: universePortfolioUids(selectedUniverse),
  }), [selectedUniverse]);
  const selectionKey = useMemo(() => {
    const normalized = normalizeWorkflowSelection(selected);
    return normalized ? JSON.stringify(normalized) : "";
  }, [selected]);
  const selection = useMemo<WorkflowSelection | null>(
    () => selectionKey ? JSON.parse(selectionKey) as WorkflowSelection : null,
    [selectionKey],
  );
  const [workflows, setWorkflows] = useState<WorkflowStateMap>(emptyWorkflowMap);
  const [storageError, setStorageError] = useState<Error | null>(null);
  const selectionRef = useRef<WorkflowSelection | null>(selection);
  const workflowsRef = useRef<WorkflowStateMap>(workflows);
  const generationRef = useRef(0);
  const actionControllers = useRef(new Map<string, AbortController>());

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  useEffect(() => {
    workflowsRef.current = workflows;
  }, [workflows]);

  useEffect(() => {
    publishWorkspaceActivity(
      workspaceId,
      enabledWorkflows.map((workflowId) => workflows[workflowId]).map((workflow) => ({
        id: workflow.workflow,
        label: WORKFLOW_NAVIGATION[workflow.workflow].label,
        navigationHref: WORKFLOW_NAVIGATION[workflow.workflow].href,
        status: workflow.status,
        source: workflow.source,
        completedStages: workflow.completedStages,
        pendingStages: workflow.pendingStages,
        error: workflow.error?.message ?? null,
      })),
    );
  }, [enabledWorkflows, workflows, workspaceId]);

  useEffect(() => () => clearWorkspaceActivity(workspaceId), [workspaceId]);

  const commit = useCallback(
    (
      expectedSelection: WorkflowSelection,
      workflow: AnalysisWorkflow,
      update: (current: AnalysisWorkflowState) => AnalysisWorkflowState,
    ) => {
      setWorkflows((currentMap) => {
        const current = currentMap[workflow];
        if (!current.selection || !sameWorkflowSelection(current.selection, expectedSelection)) {
          return currentMap;
        }
        const next = update(current);
        if (next === current) return currentMap;
        if (next.status === "partial" || next.status === "ready" || next.status === "error") {
          const persisted: WorkflowCacheRecord = {
            schemaVersion: 6,
            workflow,
            selection: expectedSelection,
            inputs: next.inputs,
            status: next.status,
            completedStages: next.completedStages,
            frames: next.frames,
            curveSummary: next.curveSummary,
            ...(next.error ? { error: next.error.message } : {}),
            savedAt: next.savedAt ?? new Date().toISOString(),
          };
          const persistenceError = writeWorkflowRecord(persisted);
          if (persistenceError) queueMicrotask(() => setStorageError(persistenceError));
        }
        return { ...currentMap, [workflow]: next };
      });
    },
    [],
  );

  const beginStage = useCallback(
    (expectedSelection: WorkflowSelection, workflowsToUpdate: AnalysisWorkflow[], stage: string) => {
      for (const workflow of workflowsToUpdate) {
        commit(expectedSelection, workflow, (current) => ({
          ...current,
          status: "loading",
          pendingStages: unique([...current.pendingStages, stage]),
          stageErrors: withoutKey(current.stageErrors, stage),
          error: null,
          source: "network",
          activeStage: stage,
        }));
      }
    },
    [commit],
  );

  const completeStage = useCallback(
    (
      expectedSelection: WorkflowSelection,
      workflow: AnalysisWorkflow,
      stage: string,
      frames: Record<string, TabularFrame>,
      inputs?: Record<string, unknown>,
    ) => {
      commit(expectedSelection, workflow, (current) => {
        const pendingStages = current.pendingStages.filter((value) => value !== stage);
        const stageErrors = withoutKey(current.stageErrors, stage);
        const completedStages = unique([...current.completedStages, stage]);
        const savedAt = new Date().toISOString();
        return {
          ...current,
          inputs: inputs ?? current.inputs,
          completedStages,
          pendingStages,
          frames: mergeFrameMaps(current.frames, frames),
          stageErrors,
          error: errorFromStages(stageErrors),
          status: resolvedStatus(workflow, completedStages, pendingStages, stageErrors),
          source: "network",
          savedAt,
          activeStage: pendingStages.at(-1),
        };
      });
    },
    [commit],
  );

  const failStage = useCallback(
    (
      expectedSelection: WorkflowSelection,
      workflowsToUpdate: AnalysisWorkflow[],
      stage: string,
      error: unknown,
    ) => {
      const normalized = normalizeError(error);
      if (normalized.name === "AbortError") return;
      for (const workflow of workflowsToUpdate) {
        commit(expectedSelection, workflow, (current) => {
          const pendingStages = current.pendingStages.filter((value) => value !== stage);
          const stageErrors = { ...current.stageErrors, [stage]: normalized.message };
          return {
            ...current,
            pendingStages,
            stageErrors,
            error: normalized,
            status: pendingStages.length ? "loading" : "error",
            source: "network",
            savedAt: new Date().toISOString(),
            activeStage: pendingStages.at(-1),
          };
        });
      }
    },
    [commit],
  );

  const completeCurveResponse = useCallback(
    (
      expectedSelection: WorkflowSelection,
      stage: "curve-prepare" | "curve-scenario",
      response: CurveScenarioResponse,
      inputs: CurveScenarioRequest,
    ) => {
      commit(expectedSelection, "shock-studio", (current) => {
        const pendingStages = current.pendingStages.filter((value) => value !== stage);
        const stageErrors =
          response.status === "error"
            ? { ...current.stageErrors, [stage]: responseError(response) }
            : withoutKey(current.stageErrors, stage);
        const previousStages =
          stage === "curve-prepare"
            ? current.completedStages.filter((value) => value !== "curve-scenario")
            : current.completedStages;
        const completedStages =
          response.status === "ready"
            ? unique([
                ...previousStages,
                "curve-prepare",
                ...(stage === "curve-scenario" ? ["curve-scenario"] : []),
              ])
            : previousStages.filter((value) => value !== stage);
        const curveSummary: CurveResultSummary = {
          responseStatus: response.status,
          requestHash: response.request_hash,
          totalBasePrice: response.total_base_price,
          totalScenarioPrice: response.total_scenario_price,
          resolution: response.resolution,
        };
        return {
          ...current,
          inputs: { ...inputs },
          completedStages,
          pendingStages,
          frames: mergeCurveResponseFrames(current.frames, stage, response),
          curveSummary,
          stageErrors,
          error: errorFromStages(stageErrors),
          status: resolvedStatus("shock-studio", completedStages, pendingStages, stageErrors),
          source: "network",
          savedAt: new Date().toISOString(),
          activeStage: pendingStages.at(-1),
        };
      });
    },
    [commit],
  );

  useEffect(() => {
    generationRef.current += 1;
    const generation = generationRef.current;
    for (const controller of actionControllers.current.values()) controller.abort();
    actionControllers.current.clear();
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      if (generationRef.current !== generation) return;
      if (!selection) {
        setWorkflows(emptyWorkflowMap());
        return;
      }
      const restored = restoreWorkflowMap(selection, setStorageError);
      setWorkflows(restored);
      startSelectionWorkload({
        selection,
        restored,
        enabledWorkflows,
        signal: controller.signal,
        beginStage,
        completeStage,
        failStage,
        completeCurveResponse,
      });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [beginStage, completeCurveResponse, completeStage, enabledWorkflows, failStage, selection, selectionKey]);

  const refreshWorkflow = useCallback(
    async (
      workflow: Exclude<AnalysisWorkflow, "shock-studio">,
      inputs: PortfolioSnapshotOptions = defaultSnapshotOptions(workflowToSection(workflow)),
    ) => {
      const currentSelection = selectionRef.current;
      if (!currentSelection) return;
      const actionKey = `snapshot:${workflow}`;
      const controller = replaceActionController(actionControllers.current, actionKey);
      const inputRecord = { ...inputs } as Record<string, unknown>;
      if (workflow === "exposures") {
        beginStage(currentSelection, [workflow], "core");
        beginStage(currentSelection, [workflow], "pricing");
        const tokenRequest = requestSnapshot(
          "token_exposures",
          currentSelection,
          tokenOptions(inputs),
          controller.signal,
        )
          .then((response) =>
            completeStage(
              currentSelection,
              workflow,
              "core",
              pickFrames(response.frames, CORE_FRAME_KEYS.exposures),
              inputRecord,
            ),
          )
          .catch((error) => failStage(currentSelection, [workflow], "core", error));
        const maturityRequest = requestSnapshot(
          "maturity_exposures",
          currentSelection,
          maturityOptions(inputs),
          controller.signal,
          true,
        )
          .then((response) =>
            completeStage(
              currentSelection,
              workflow,
              "pricing",
              pickFrames(response.frames, PRICING_FRAME_KEYS),
              inputRecord,
            ),
          )
          .catch((error) => failStage(currentSelection, [workflow], "pricing", error));
        await Promise.all([tokenRequest, maturityRequest]);
        releaseActionController(actionControllers.current, actionKey, controller);
        return;
      }

      const section = workflowToSection(workflow);
      const pricing = workflow === "diagnostics";
      beginStage(currentSelection, [workflow], pricing ? "pricing" : "core");
      try {
        const response = await requestSnapshot(
          section,
          currentSelection,
          inputs,
          controller.signal,
          pricing,
        );
        commit(currentSelection, workflow, (current) => {
          const stages = REQUIRED_STAGES[workflow];
          return {
            ...current,
            inputs: inputRecord,
            completedStages: stages,
            pendingStages: [],
            frames: response.frames,
            error: null,
            stageErrors: {},
            status: "ready",
            source: "network",
            savedAt: new Date().toISOString(),
            activeStage: undefined,
          };
        });
      } catch (error) {
        failStage(currentSelection, [workflow], pricing ? "pricing" : "core", error);
      } finally {
        releaseActionController(actionControllers.current, actionKey, controller);
      }
    },
    [beginStage, commit, completeStage, failStage],
  );

  const prepareShockStudio = useCallback(
    async (request: CurveScenarioRequest) => {
      const currentSelection = selectionRef.current;
      if (!currentSelection) throw new Error("Select a portfolio group first.");
      let portfolioLinks = workflowsRef.current["shock-studio"].frames.portfolio_curve_links;
      if (!portfolioLinksMatchMarketDataSet(portfolioLinks, request.market_data_set)) {
        const linkController = replaceActionController(
          actionControllers.current,
          "curve-portfolio-links",
        );
        beginStage(currentSelection, ["shock-studio"], "portfolio-links");
        try {
          portfolioLinks = await pricingApiPost<TabularFrame>(
            "/workspace/portfolio-analytics/curves/portfolio-links",
            request,
            linkController.signal,
          );
          if (portfolioLinks.status === "error") {
            throw new Error(portfolioLinks.error ?? "Portfolio curve discovery failed");
          }
          completeStage(
            currentSelection,
            "shock-studio",
            "portfolio-links",
            { portfolio_curve_links: portfolioLinks },
          );
        } catch (error) {
          failStage(currentSelection, ["shock-studio"], "portfolio-links", error);
          throw error;
        } finally {
          releaseActionController(
            actionControllers.current,
            "curve-portfolio-links",
            linkController,
          );
        }
      }
      const linkedCurveIds = portfolioLinkedCurveIds(portfolioLinks);
      const transportRequest: CurveScenarioRequest = {
        ...request,
        group_uids: [],
        portfolio_uids: null,
        scenario_name: `${request.scenario_name || "Curve scenario"} preview`,
        additional_curve_identifiers: unique([
          ...linkedCurveIds,
          ...request.additional_curve_identifiers,
        ]).slice(0, 25),
      };
      return await runCurveAction({
        kind: "curve-prepare",
        path: "/workspace/portfolio-analytics/curve-scenario/prepare",
        request,
        transportRequest,
        transformResponse: (response) =>
          reconcileCurvePreview(response, portfolioLinks, request.additional_curve_identifiers),
        selectionRef,
        controllers: actionControllers.current,
        beginStage,
        completeCurveResponse,
        failStage,
      });
    },
    [beginStage, completeCurveResponse, completeStage, failStage],
  );

  const runCurveScenario = useCallback(
    (request: CurveScenarioRequest) =>
      runCurveAction({
        kind: "curve-scenario",
        path: "/workspace/portfolio-analytics/curve-scenario/run",
        request,
        selectionRef,
        controllers: actionControllers.current,
        beginStage,
        completeCurveResponse,
        failStage,
      }),
    [beginStage, completeCurveResponse, failStage],
  );

  const saveShockStudioDraft = useCallback((request: CurveScenarioRequest) => {
    const currentSelection = selectionRef.current;
    if (!currentSelection) return;
    commit(currentSelection, "shock-studio", (current) => ({
      ...current,
      inputs: { ...request },
      savedAt: new Date().toISOString(),
    }));
  }, [commit]);

  const refreshCurveYields = useCallback(async () => {
    const currentSelection = selectionRef.current;
    if (!currentSelection) return;
    const actionKey = "curve-instrument-yields";
    const controller = replaceActionController(actionControllers.current, actionKey);
    beginStage(currentSelection, ["shock-studio"], "pricing");
    try {
      const response = await pricingApiPost<CompositeResponse>(
        "/workspace/portfolio-analytics/snapshot",
        baselineMaturityRequest(currentSelection),
        controller.signal,
      ).then(assertCompositeReady);
      completeStage(
        currentSelection,
        "shock-studio",
        "pricing",
        pickFrames(response.frames, ["instrument_yields"]),
        baselineInputs("shock-studio"),
      );
    } catch (error) {
      failStage(currentSelection, ["shock-studio"], "pricing", error);
    } finally {
      releaseActionController(actionControllers.current, actionKey, controller);
    }
  }, [beginStage, completeStage, failStage]);

  const scenarioResult = useMemo(() => {
    const state = workflows["shock-studio"];
    return state.completedStages.includes("curve-scenario")
      ? curveResponseFromState(state)
      : undefined;
  }, [workflows]);

  const value = useMemo<AnalysisWorkspaceContextValue>(
    () => ({
      workflows,
      scenarioResult,
      storageError,
      refreshWorkflow,
      prepareShockStudio,
      runCurveScenario,
      refreshCurveYields,
      saveShockStudioDraft,
    }),
    [
      workflows,
      scenarioResult,
      storageError,
      refreshWorkflow,
      prepareShockStudio,
      runCurveScenario,
      refreshCurveYields,
      saveShockStudioDraft,
    ],
  );

  return <AnalysisContext.Provider value={value}>{children}</AnalysisContext.Provider>;
}

export function useAnalysisWorkspaces(): AnalysisWorkspaceContextValue {
  const context = useContext(AnalysisContext);
  if (!context) throw new Error("AnalysisWorkflowProvider is missing");
  return context;
}

export function useAnalysisWorkflow(workflow: AnalysisWorkflow): AnalysisWorkflowState {
  return useAnalysisWorkspaces().workflows[workflow];
}

export function curveResponseFromState(
  state: AnalysisWorkflowState,
): CurveScenarioResponse | undefined {
  if (!state.curveSummary) return undefined;
  return {
    status: state.curveSummary.responseStatus,
    request_hash: state.curveSummary.requestHash,
    total_base_price: state.curveSummary.totalBasePrice,
    total_scenario_price: state.curveSummary.totalScenarioPrice,
    resolution: state.curveSummary.resolution,
    frames: Object.fromEntries(
      Object.entries(state.frames).filter(([key]) => !SYSTEM_CURVE_FRAME_KEYS.has(key)),
    ),
  };
}

export function mergeCurveResponseFrames(
  currentFrames: Record<string, TabularFrame>,
  stage: "curve-prepare" | "curve-scenario",
  response: CurveScenarioResponse,
): Record<string, TabularFrame> {
  const systemFrames = Object.fromEntries(
    Object.entries(currentFrames).filter(([key]) => SYSTEM_CURVE_FRAME_KEYS.has(key)),
  );
  const retainedPreviewFrames =
    stage === "curve-scenario" && response.status === "error"
      ? Object.fromEntries(
          Object.entries(currentFrames).filter(([key]) => CURVE_PREVIEW_FRAME_KEYS.has(key)),
        )
      : {};
  return { ...systemFrames, ...response.frames, ...retainedPreviewFrames };
}

function startSelectionWorkload({
  selection,
  restored,
  enabledWorkflows,
  signal,
  beginStage,
  completeStage,
  failStage,
  completeCurveResponse,
}: {
  selection: WorkflowSelection;
  restored: WorkflowStateMap;
  enabledWorkflows: AnalysisWorkflow[];
  signal: AbortSignal;
  beginStage: (selection: WorkflowSelection, workflows: AnalysisWorkflow[], stage: string) => void;
  completeStage: (
    selection: WorkflowSelection,
    workflow: AnalysisWorkflow,
    stage: string,
    frames: Record<string, TabularFrame>,
    inputs?: Record<string, unknown>,
  ) => void;
  failStage: (
    selection: WorkflowSelection,
    workflows: AnalysisWorkflow[],
    stage: string,
    error: unknown,
  ) => void;
  completeCurveResponse: (
    selection: WorkflowSelection,
    stage: "curve-prepare" | "curve-scenario",
    response: CurveScenarioResponse,
    inputs: CurveScenarioRequest,
  ) => void;
}): void {
  const enabled = new Set(enabledWorkflows);
  const coreTargets = CORE_WORKFLOWS.filter(
    (workflow) => enabled.has(workflow) && needsStage(restored[workflow], "core"),
  );
  const curveState = restored["shock-studio"];
  const pricingTargets = PRICING_WORKFLOWS.filter((workflow) =>
    enabled.has(workflow) && (
      needsStage(restored[workflow], "pricing") ||
      (
        workflow === "shock-studio" &&
        (
          !curveState.frames.instrument_yields?.columns.includes("instrument_yield") ||
          !curveState.frames.latest_weights
        )
      )
    ),
  );
  const shockEnabled = enabled.has("shock-studio");
  const needsMarketSets = shockEnabled && needsStage(curveState, "market-data-sets");
  const needsPortfolioLinks =
    shockEnabled && (
      needsStage(curveState, "portfolio-links") ||
      !curveState.frames.portfolio_curve_links?.columns.includes("instrument_maturity_date")
    );
  const needsCurvePrepare = shockEnabled && needsStage(curveState, "curve-prepare");
  const hasNetworkWork =
    coreTargets.length > 0 ||
    pricingTargets.length > 0 ||
    needsMarketSets ||
    needsPortfolioLinks ||
    needsCurvePrepare;
  if (!hasNetworkWork) return;

  void startSharedRuntimeWarmup().catch(() => undefined);

  if (coreTargets.length) {
    beginStage(selection, coreTargets, "core");
    apiPost<CompositeResponse>(
      "/workspace/portfolio-analytics/snapshot",
      baselineCoreRequest(selection),
      signal,
    )
      .then(assertCompositeReady)
      .then((response) => {
        for (const workflow of coreTargets) {
          if (workflow === "shock-studio") continue;
          completeStage(
            selection,
            workflow,
            "core",
            pickFrames(response.frames, CORE_FRAME_KEYS[workflow]),
            baselineInputs(workflow),
          );
        }
      })
      .catch((error) => failStage(selection, coreTargets, "core", error));
  }

  if (pricingTargets.length) {
    beginStage(selection, pricingTargets, "pricing");
    pricingApiPost<CompositeResponse>(
      "/workspace/portfolio-analytics/snapshot",
      baselineMaturityRequest(selection),
      signal,
    )
      .then(assertCompositeReady)
      .then((response) => {
        for (const workflow of pricingTargets) {
          completeStage(
            selection,
            workflow,
            "pricing",
            pickFrames(response.frames, PRICING_FRAME_KEYS),
            baselineInputs(workflow),
          );
        }
      })
      .catch((error) => failStage(selection, pricingTargets, "pricing", error));
  }

  if (needsMarketSets) {
    void fetchCurveFrame(
        selection,
        "market-data-sets",
        "market_data_sets",
        "/workspace/portfolio-analytics/market-data-sets",
        { include_inactive: false },
        signal,
        beginStage,
        completeStage,
        failStage,
      );
  }
  const portfolioLinksPromise = needsPortfolioLinks
    ? fetchCurveFrame(
        selection,
        "portfolio-links",
        "portfolio_curve_links",
        "/workspace/portfolio-analytics/curves/portfolio-links",
        defaultCurveRequest(selection),
        signal,
        beginStage,
        completeStage,
        failStage,
      )
    : Promise.resolve(curveState.frames.portfolio_curve_links);

  if (needsCurvePrepare) {
    beginStage(selection, ["shock-studio"], "curve-prepare");
    portfolioLinksPromise
      .then((portfolioLinks) => {
        const request = defaultCurveRequest(selection);
        const previewRequest: CurveScenarioRequest = {
          ...request,
          group_uids: [],
          portfolio_uids: null,
          scenario_name: "Curve node preview",
          additional_curve_identifiers: portfolioLinkedCurveIds(portfolioLinks),
          sections: [
            "curve_universe",
            "base_curve_nodes",
            "bumped_curve_nodes",
          ],
        };
        return pricingApiPost<CurveScenarioResponse>(
          "/workspace/portfolio-analytics/curve-scenario/prepare",
          previewRequest,
          signal,
        ).then((response) => ({
          response: reconcileCurvePreview(response, portfolioLinks, []),
          request,
        }));
      })
      .then(({ response, request }) =>
        completeCurveResponse(selection, "curve-prepare", response, request),
      )
      .catch((error) => failStage(selection, ["shock-studio"], "curve-prepare", error));
  }
}

async function fetchCurveFrame(
  selection: WorkflowSelection,
  stage: string,
  frameKey: string,
  path: string,
  body: unknown,
  signal: AbortSignal,
  beginStage: (selection: WorkflowSelection, workflows: AnalysisWorkflow[], stage: string) => void,
  completeStage: (
    selection: WorkflowSelection,
    workflow: AnalysisWorkflow,
    stage: string,
    frames: Record<string, TabularFrame>,
  ) => void,
  failStage: (
    selection: WorkflowSelection,
    workflows: AnalysisWorkflow[],
    stage: string,
    error: unknown,
  ) => void,
): Promise<TabularFrame | undefined> {
  beginStage(selection, ["shock-studio"], stage);
  try {
    const frame = await pricingApiPost<TabularFrame>(path, body, signal);
    if (frame.status === "error") throw new Error(frame.error ?? `${stage} failed`);
    completeStage(selection, "shock-studio", stage, { [frameKey]: frame });
    return frame;
  } catch (error) {
    failStage(selection, ["shock-studio"], stage, error);
    throw error;
  }
}

async function runCurveAction({
  kind,
  path,
  request,
  transportRequest,
  transformResponse,
  selectionRef,
  controllers,
  beginStage,
  completeCurveResponse,
  failStage,
}: {
  kind: "curve-prepare" | "curve-scenario";
  path: string;
  request: CurveScenarioRequest;
  transportRequest?: CurveScenarioRequest;
  transformResponse?: (response: CurveScenarioResponse) => CurveScenarioResponse;
  selectionRef: { current: WorkflowSelection | null };
  controllers: Map<string, AbortController>;
  beginStage: (selection: WorkflowSelection, workflows: AnalysisWorkflow[], stage: string) => void;
  completeCurveResponse: (
    selection: WorkflowSelection,
    stage: "curve-prepare" | "curve-scenario",
    response: CurveScenarioResponse,
    inputs: CurveScenarioRequest,
  ) => void;
  failStage: (
    selection: WorkflowSelection,
    workflows: AnalysisWorkflow[],
    stage: string,
    error: unknown,
  ) => void;
}): Promise<CurveScenarioResponse> {
  const selection = selectionRef.current;
  if (!selection) throw new Error("Select a portfolio group first.");
  const controller = replaceActionController(controllers, "curve-action");
  beginStage(selection, ["shock-studio"], kind);
  try {
    const rawResponse = await pricingApiPost<CurveScenarioResponse>(
      path,
      transportRequest ?? request,
      controller.signal,
    );
    const response = transformResponse ? transformResponse(rawResponse) : rawResponse;
    completeCurveResponse(selection, kind, response, request);
    return response;
  } catch (error) {
    failStage(selection, ["shock-studio"], kind, error);
    throw error;
  } finally {
    releaseActionController(controllers, "curve-action", controller);
  }
}

function restoreWorkflowMap(
  selection: WorkflowSelection,
  reportStorageError: (error: Error | null) => void,
): WorkflowStateMap {
  let firstError: Error | null = null;
  const entries = ANALYSIS_WORKFLOWS.map((workflow) => {
    const { record, error } = readWorkflowRecord(workflow, selection);
    if (error && !firstError) firstError = error;
    if (!record) return [workflow, queuedWorkflowState(workflow, selection)] as const;
    return [
      workflow,
      {
        workflow,
        selection,
        inputs: record.inputs,
        status: record.status,
        completedStages: record.completedStages,
        pendingStages: [],
        frames: record.frames,
        curveSummary: record.curveSummary,
        error: record.error ? new Error(record.error) : null,
        stageErrors: {},
        source: "local-storage",
        savedAt: record.savedAt,
      } satisfies AnalysisWorkflowState,
    ] as const;
  });
  queueMicrotask(() => reportStorageError(firstError));
  return Object.fromEntries(entries) as WorkflowStateMap;
}

function emptyWorkflowMap(): WorkflowStateMap {
  return Object.fromEntries(
    ANALYSIS_WORKFLOWS.map((workflow) => [workflow, emptyWorkflowState(workflow)]),
  ) as WorkflowStateMap;
}

function emptyWorkflowState(workflow: AnalysisWorkflow): AnalysisWorkflowState {
  return {
    workflow,
    selection: null,
    inputs: baselineInputs(workflow),
    status: "idle",
    completedStages: [],
    pendingStages: [],
    frames: {},
    error: null,
    stageErrors: {},
    source: "none",
  };
}

function queuedWorkflowState(
  workflow: AnalysisWorkflow,
  selection: WorkflowSelection,
): AnalysisWorkflowState {
  return {
    ...emptyWorkflowState(workflow),
    selection,
    status: "queued",
    source: "network",
  };
}

function baselineInputs(workflow: AnalysisWorkflow): Record<string, unknown> {
  if (workflow === "shock-studio") {
    return {
      portfolio_notional: 1_000_000,
      valuation_date: new Date().toISOString().slice(0, 10),
      market_data_set: "default",
      scenario_name: "Curve scenario",
      carry_days: 365,
      use_latest_curve_observation: true,
    };
  }
  return { ...defaultSnapshotOptions(workflowToSection(workflow)) };
}

function baselineCoreRequest(selection: WorkflowSelection): PortfolioSnapshotRequest {
  return {
    group_uids: selection.groupUids,
    portfolio_uids: selection.portfolioUids.length ? selection.portfolioUids : null,
    sections: CORE_SNAPSHOT_SECTIONS,
    include_asset_detail: true,
    ...defaultSnapshotOptions("exposures"),
    ...defaultSnapshotOptions("relative"),
  };
}

function baselineMaturityRequest(selection: WorkflowSelection): PortfolioSnapshotRequest {
  return {
    group_uids: selection.groupUids,
    portfolio_uids: selection.portfolioUids.length ? selection.portfolioUids : null,
    sections: ["holdings", "maturity_exposures"],
    ...maturityOptions(defaultSnapshotOptions("exposures")),
  };
}

function defaultCurveRequest(selection: WorkflowSelection): CurveScenarioRequest {
  return {
    group_uids: selection.groupUids,
    portfolio_uids: selection.portfolioUids.length ? selection.portfolioUids : null,
    portfolio_notional: 1_000_000,
    valuation_date: new Date().toISOString().slice(0, 10),
    market_data_set: "default",
    scenario_name: "Curve scenario",
    curve_bumps: {},
    curve_overrides: {},
    additional_curve_identifiers: [],
    include_curve_nodes: true,
    include_par_curve: false,
    use_latest_curve_observation: true,
    carry_days: 365,
    parallel_bp: 0,
    key_rate_bp: {},
    sections: [
      "curve_universe",
      "curve_requirements",
      "base_curve_nodes",
      "bumped_curve_nodes",
      "pricing_errors",
    ],
  };
}

function portfolioLinkedCurveIds(frame?: TabularFrame): string[] {
  return unique(
    frameRows(frame)
      .filter((row) => String(row.status ?? "").toLowerCase() === "ready")
      .map((row) => String(row.curve_identifier ?? "").trim())
      .filter(Boolean),
  ).slice(0, 25);
}

function portfolioLinksMatchMarketDataSet(
  frame: TabularFrame | undefined,
  marketDataSet: string,
): boolean {
  if (!frame) return false;
  if (!frame.columns.includes("instrument_maturity_date")) return false;
  const rows = frameRows(frame);
  if (!rows.length) return false;
  return rows.every(
    (row) => String(row.market_data_set ?? "").trim() === marketDataSet.trim(),
  );
}

function reconcileCurvePreview(
  response: CurveScenarioResponse,
  portfolioLinks: TabularFrame | undefined,
  supplementalIdentifiers: string[],
): CurveScenarioResponse {
  if (!portfolioLinks) return response;
  const linkRows = frameRows(portfolioLinks);
  const linksByCurve = new Map<string, Record<string, unknown>[]>();
  for (const row of linkRows) {
    if (String(row.status ?? "").toLowerCase() !== "ready") continue;
    const identifier = String(row.curve_identifier ?? "").trim();
    if (!identifier) continue;
    if (!linksByCurve.has(identifier)) linksByCurve.set(identifier, []);
    linksByCurve.get(identifier)!.push(row);
  }
  const supplemental = new Set(supplementalIdentifiers);
  const universeFrame = response.frames.curve_universe;
  const universeRows = frameRows(universeFrame).map((row) => {
    const identifier = String(row.curve_identifier ?? "").trim();
    const links = linksByCurve.get(identifier);
    if (!links?.length) return row;
    const portfolios = new Set(
      links.map((link) =>
        String(link.portfolio_uid ?? link.portfolio_identifier ?? link.portfolio_name ?? ""),
      ).filter(Boolean),
    );
    const instruments = new Set(
      links.map((link) =>
        `${String(link.portfolio_uid ?? link.portfolio_identifier ?? "")}:${String(link.asset_identifier ?? "")}`,
      ).filter((value) => !value.endsWith(":")),
    );
    const roles = unique(links.map((link) => String(link.role_key ?? "")).filter(Boolean));
    const indexes = unique(
      links.map((link) => String(link.index_identifier ?? "")).filter(Boolean),
    );
    return {
      ...row,
      selection_source: supplemental.has(identifier)
        ? "portfolio + supplemental"
        : "portfolio requirement",
      portfolio_count: portfolios.size,
      instrument_count: instruments.size,
      pricing_roles: roles.join(", "),
      index_identifiers: indexes.join(", "),
    };
  });
  const frames = {
    ...response.frames,
    curve_requirements: portfolioLinks,
    ...(universeFrame
      ? { curve_universe: { ...universeFrame, rows: universeRows } }
      : {}),
  };
  if (!response.resolution) return { ...response, frames };

  const requirementRows = linkRows.filter((row) => Boolean(row.curve_role));
  const unresolvedRequirements = requirementRows.filter(
    (row) => String(row.status ?? "").toLowerCase() !== "ready",
  ).length;
  const resolvedCurves = new Set(
    universeRows
      .filter((row) => String(row.status ?? "").toLowerCase() === "ready")
      .map((row) => String(row.curve_identifier ?? ""))
      .filter(Boolean),
  ).size;
  const sourcePositions = new Set(
    linkRows.map((row) =>
      String(
        row.line_id ??
        `${String(row.portfolio_uid ?? row.portfolio_identifier ?? "")}:${String(row.asset_identifier ?? "")}`,
      ),
    ).filter(Boolean),
  ).size;
  const state = resolvedCurves
    ? unresolvedRequirements
      ? "partial"
      : "ready"
    : requirementRows.length
      ? "blocked"
      : "not_required";
  return {
    ...response,
    frames,
    resolution: {
      ...response.resolution,
      state,
      source_position_count: sourcePositions,
      requirement_count: requirementRows.length,
      resolved_curve_count: resolvedCurves,
      unresolved_requirement_count: unresolvedRequirements,
      message:
        state === "ready"
          ? "Portfolio-linked and supplemental curves resolved successfully."
          : response.resolution.message,
    },
  };
}

function requestSnapshot(
  section: PortfolioSnapshotSection,
  selection: WorkflowSelection,
  options: PortfolioSnapshotOptions,
  signal: AbortSignal,
  pricing = false,
): Promise<CompositeResponse> {
  const body = snapshotBody(
    section,
    { groupUids: selection.groupUids, portfolioUids: selection.portfolioUids },
    options,
  );
  const request = pricing
    ? pricingApiPost<CompositeResponse>(
        "/workspace/portfolio-analytics/snapshot",
        body,
        signal,
      )
    : apiPost<CompositeResponse>(
        "/workspace/portfolio-analytics/snapshot",
        body,
        signal,
      );
  return request.then(assertCompositeReady);
}

function assertCompositeReady(response: CompositeResponse): CompositeResponse {
  if (response.status === "error") {
    throw new Error(responseError(response));
  }
  return response;
}

function responseError(response: CompositeResponse): string {
  const rows = frameRows(response.frames.snapshot_errors ?? response.frames.pricing_errors);
  const message = rows.find((row) => row.message || row.error);
  return String(message?.message ?? message?.error ?? "The analysis request failed.");
}

function workflowToSection(
  workflow: Exclude<AnalysisWorkflow, "shock-studio">,
): PortfolioSnapshotSection {
  return workflow === "exposures" ? "token_exposures" : workflow;
}

function tokenOptions(options: PortfolioSnapshotOptions): PortfolioSnapshotOptions {
  return {
    include_asset_detail: true,
    tokens: options.tokens,
    match_mode: options.match_mode,
    case_insensitive: options.case_insensitive,
    include_others: options.include_others,
  };
}

function maturityOptions(options: PortfolioSnapshotOptions): PortfolioSnapshotOptions {
  return {
    include_asset_detail: true,
    bucket_days: options.bucket_days,
    value_end: options.value_end,
    valuation_date: options.valuation_date,
  };
}

function needsStage(state: AnalysisWorkflowState, stage: string): boolean {
  return !state.completedStages.includes(stage);
}

function resolvedStatus(
  workflow: AnalysisWorkflow,
  completedStages: string[],
  pendingStages: string[],
  errors: Record<string, string>,
): WorkflowRuntimeStatus {
  if (pendingStages.length) return "loading";
  if (Object.keys(errors).length) return "error";
  return REQUIRED_STAGES[workflow].every((stage) => completedStages.includes(stage))
    ? "ready"
    : "partial";
}

function pickFrames(
  frames: Record<string, TabularFrame>,
  keys: string[],
): Record<string, TabularFrame> {
  return Object.fromEntries(keys.flatMap((key) => (frames[key] ? [[key, frames[key]]] : [])));
}

function mergeFrameMaps(
  current: Record<string, TabularFrame>,
  incoming: Record<string, TabularFrame>,
): Record<string, TabularFrame> {
  const merged = { ...current, ...incoming };
  if (current.snapshot_errors && incoming.snapshot_errors) {
    merged.snapshot_errors = mergeFrames(current.snapshot_errors, incoming.snapshot_errors);
  }
  return merged;
}

function mergeFrames(left: TabularFrame, right: TabularFrame): TabularFrame {
  const columns = unique([...left.columns, ...right.columns]);
  const seen = new Set<string>();
  const rows = [...left.rows, ...right.rows].filter((row) => {
    const key = JSON.stringify(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { ...right, status: "ready", columns, rows };
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([candidate]) => candidate !== key));
}

function errorFromStages(errors: Record<string, string>): Error | null {
  const messages = Object.values(errors);
  return messages.length ? new Error(messages.join("; ")) : null;
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function replaceActionController(
  controllers: Map<string, AbortController>,
  key: string,
): AbortController {
  controllers.get(key)?.abort();
  const controller = new AbortController();
  controllers.set(key, controller);
  return controller;
}

function releaseActionController(
  controllers: Map<string, AbortController>,
  key: string,
  controller: AbortController,
): void {
  if (controllers.get(key) === controller) controllers.delete(key);
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
