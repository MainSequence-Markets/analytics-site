import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Info,
  LoaderCircle,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CurveKeyNodesChart } from "@/components/charts/curve-key-nodes-chart";
import { FrameGrid } from "@/components/data-grid/frame-grid";
import { CollapsiblePanel } from "@/components/ui/collapsible-panel";
import {
  EmptyState,
  KpiGrid,
  PageHeader,
  Panel,
  QueryMessage,
} from "@/components/ui/surfaces";
import {
  usePricingCurveSearch,
} from "@/lib/api/pricing-reference-data";
import { CurveShapeControls } from "@/features/portfolio-analytics/shock-studio/curve-shape-controls";
import {
  curveResolutionPresentation,
  pricingErrorMessage,
  type CurveResolutionPresentation,
} from "@/features/portfolio-analytics/shock-studio/curve-resolution";
import {
  portfolioWeightReadiness,
  type PortfolioWithoutWeights,
} from "@/features/portfolio-analytics/shock-studio/portfolio-readiness";
import {
  curveResponseFromState,
  useAnalysisWorkspaces,
  useAnalysisWorkflow,
} from "@/features/portfolio-analytics/workflows/workflow-provider";
import type {
  CurveScenarioSection,
  CurveScenarioRequest,
  CurveScenarioResponse,
} from "@/lib/api/types";
import {
  curveShockNodes,
  normalizeCurveBump,
  type CurveBump,
} from "@/lib/curves/curve-shapes";
import { frameRows } from "@/lib/frames/utils";
import {
  universeGroupUids,
  universePortfolioUids,
} from "@/lib/universe/model";
import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";

const PREPARE_CURVE_SECTIONS: CurveScenarioSection[] = [
  "curve_universe",
  "curve_requirements",
  "base_curve_nodes",
  "bumped_curve_nodes",
  "pricing_errors",
];
const DEDICATED_CURVE_FRAMES = new Set<string>([
  "curve_universe",
  "curve_requirements",
  "base_curve_nodes",
  "bumped_curve_nodes",
]);

export function ShockStudioPage() {
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const selection = useMemo(() => ({
    groupUids: universeGroupUids(activeUniverse),
    portfolioUids: universePortfolioUids(activeUniverse),
  }), [activeUniverse]);
  const curveWorkflow = useAnalysisWorkflow("shock-studio");
  const {
    prepareShockStudio,
    refreshCurveYields,
    runCurveScenario,
    saveShockStudioDraft,
    scenarioResult,
  } = useAnalysisWorkspaces();
  const [notional, setNotional] = useState(1_000_000);
  const [valuationDate, setValuationDate] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [marketDataSet, setMarketDataSet] = useState("default");
  const [scenarioName, setScenarioName] = useState("Curve scenario");
  const [carryDays, setCarryDays] = useState(365);
  const [useLatestCurve, setUseLatestCurve] = useState(true);
  const [bumps, setBumps] = useState<Record<string, CurveBump>>({});
  const bumpsRef = useRef<Record<string, CurveBump>>({});
  const [showPortfolioYields, setShowPortfolioYields] = useState(false);
  const [additionalCurves, setAdditionalCurves] = useState<string[]>([]);
  const [activeFrame, setActiveFrame] = useState("portfolio_impacts");
  const hydratedWorkflow = useRef("");
  const marketSetsFrame = curveWorkflow.frames.market_data_sets;
  const portfolioLinksFrame = curveWorkflow.frames.portfolio_curve_links;
  const instrumentYieldsFrame = curveWorkflow.frames.instrument_yields;
  const selectedPortfoliosFrame = curveWorkflow.frames.selected_portfolios;
  const latestWeightsFrame = curveWorkflow.frames.latest_weights;
  const selectedPortfolioRows = useMemo(
    () => frameRows(selectedPortfoliosFrame),
    [selectedPortfoliosFrame],
  );
  const latestWeightRows = useMemo(
    () => frameRows(latestWeightsFrame),
    [latestWeightsFrame],
  );
  const portfolioLinkRows = useMemo(
    () => frameRows(portfolioLinksFrame),
    [portfolioLinksFrame],
  );
  const portfolioPlotRows = useMemo(() => {
    const yieldsByAsset = new Map(
      frameRows(instrumentYieldsFrame).map((row) => [
        String(row.asset_identifier ?? ""),
        row,
      ]),
    );
    return portfolioLinkRows.map((row) => ({
      ...row,
      ...(yieldsByAsset.get(String(row.asset_identifier ?? "")) ?? {}),
    }));
  }, [instrumentYieldsFrame, portfolioLinkRows]);
  const portfolioLinkedCurveIds = useMemo(
    () => [...new Set(
      portfolioLinkRows
        .filter((row) => String(row.status ?? "").toLowerCase() === "ready")
        .map((row) => String(row.curve_identifier ?? "").trim())
        .filter(Boolean),
    )],
    [portfolioLinkRows],
  );
  const requestedSupplementalCurves = useMemo(
    () => [...new Set(additionalCurves)].slice(0, 25),
    [additionalCurves],
  );
  useEffect(() => {
    bumpsRef.current = bumps;
  }, [bumps]);

  const requestBody = useCallback(
    (sections?: CurveScenarioSection[]): CurveScenarioRequest => ({
      group_uids: selection.groupUids,
      portfolio_uids: selection.portfolioUids.length ? selection.portfolioUids : null,
      portfolio_notional: notional,
      valuation_date: valuationDate,
      market_data_set: marketDataSet,
      scenario_name: scenarioName,
      curve_bumps: bumps,
      curve_overrides: {},
      additional_curve_identifiers: requestedSupplementalCurves,
      include_curve_nodes: true,
      include_par_curve: false,
      use_latest_curve_observation: useLatestCurve,
      carry_days: carryDays,
      parallel_bp: 0,
      key_rate_bp: {},
      ...(sections ? { sections } : {}),
    }),
    [
      bumps,
      carryDays,
      marketDataSet,
      notional,
      scenarioName,
      selection.groupUids,
      selection.portfolioUids,
      requestedSupplementalCurves,
      useLatestCurve,
      valuationDate,
    ],
  );

  const selectionContextKey = useMemo(
    () => JSON.stringify([selection.groupUids, selection.portfolioUids]),
    [selection.groupUids, selection.portfolioUids],
  );
  useEffect(() => {
    const hydrationKey = `${selectionContextKey}:${curveWorkflow.savedAt ?? ""}`;
    if (
      !selection.groupUids.length ||
      !curveWorkflow.completedStages.includes("curve-prepare") ||
      hydratedWorkflow.current === hydrationKey
    ) return;
    hydratedWorkflow.current = hydrationKey;
    const inputs = curveWorkflow.inputs;
    const handle = window.setTimeout(() => {
      setNotional(Number(inputs.portfolio_notional ?? 1_000_000));
      setValuationDate(String(inputs.valuation_date ?? new Date().toISOString().slice(0, 10)));
      setMarketDataSet(String(inputs.market_data_set ?? "default"));
      setScenarioName(String(inputs.scenario_name ?? "Curve scenario"));
      setCarryDays(Number(inputs.carry_days ?? 365));
      setUseLatestCurve(inputs.use_latest_curve_observation !== false);
      setAdditionalCurves(
        Array.isArray(inputs.additional_curve_identifiers)
          ? inputs.additional_curve_identifiers
              .map(String)
              .filter((identifier) => !portfolioLinkedCurveIds.includes(identifier))
          : [],
      );
      if (inputs.curve_bumps && typeof inputs.curve_bumps === "object") {
        setBumps(inputs.curve_bumps as Record<string, CurveBump>);
      }
    }, 0);
    return () => window.clearTimeout(handle);
  }, [
    curveWorkflow.completedStages,
    curveWorkflow.inputs,
    curveWorkflow.savedAt,
    selection.groupUids.length,
    selectionContextKey,
    portfolioLinkedCurveIds,
  ]);

  const currentPrepareBody = requestBody(PREPARE_CURVE_SECTIONS);
  const universeRequestKey = universeKeyForRequest(currentPrepareBody);
  const persistedUniverseKey = curveWorkflow.completedStages.includes("curve-prepare")
    ? universeKeyForRequest(curveWorkflow.inputs as CurveScenarioRequest)
    : "";
  const ensureBumpEditors = useCallback((response: CurveScenarioResponse) => {
    const identifiers = frameRows(response.frames.curve_universe)
      .map((row) => String(row.curve_identifier ?? ""))
      .filter(Boolean);
    setBumps((current) =>
      Object.fromEntries(
        [...new Set([...Object.keys(current), ...identifiers])].map((curve) => [
          curve,
          current[curve] ?? { parallel_bp: 0, keyrate_bp: {} },
        ]),
      ),
    );
  }, []);
  const prepareCurves = useCallback(() => {
    const body = requestBody(PREPARE_CURVE_SECTIONS);
    void prepareShockStudio(body).then(ensureBumpEditors).catch(() => undefined);
  }, [ensureBumpEditors, prepareShockStudio, requestBody]);
  const calculateScenario = useCallback(() => {
    void runCurveScenario(requestBody()).then(ensureBumpEditors).catch(() => undefined);
  }, [ensureBumpEditors, requestBody, runCurveScenario]);

  const currentUniverseResult = curveResponseFromState(curveWorkflow);
  const displayedResult = currentUniverseResult;
  const universeFrame = displayedResult?.frames.curve_universe;
  const universeRows = frameRows(universeFrame);
  const requirementsFrame = portfolioLinksFrame ?? displayedResult?.frames.curve_requirements;
  const baseNodesFrame = displayedResult?.frames.base_curve_nodes;
  const baseNodeRows = frameRows(baseNodesFrame);
  const resolution = curveResolutionPresentation(currentUniverseResult);
  const resolutionError = pricingErrorMessage(currentUniverseResult?.frames.pricing_errors);
  const universeDirty = Boolean(
    persistedUniverseKey && persistedUniverseKey !== universeRequestKey,
  );
  const curveIds = useMemo(() => [
    ...new Set([
      ...portfolioLinkedCurveIds,
      ...universeRows
        .map((row) => String(row.curve_identifier ?? ""))
        .filter(Boolean),
      ...additionalCurves,
    ]),
  ], [additionalCurves, portfolioLinkedCurveIds, universeRows]);
  const curveConfiguration = useMemo(() => buildCurveConfiguration(
    portfolioLinkRows,
    universeRows,
    additionalCurves,
  ), [additionalCurves, portfolioLinkRows, universeRows]);
  const editableCurveIds = useMemo(
    () => curveIds.filter((curve) => curveShockNodes(baseNodeRows, curve).length > 0),
    [baseNodeRows, curveIds],
  );
  const editableCurves = useMemo(
    () => editableCurveIds.map((identifier) => ({
      identifier,
      label:
        curveConfiguration.find((curve) => curve.identifier === identifier)?.displayName ??
        identifier,
    })),
    [curveConfiguration, editableCurveIds],
  );
  const portfolioYieldAvailability = useMemo(() => {
    const availability = new Map<string, boolean>();
    for (const row of portfolioPlotRows) {
      if (
        String(row.status ?? "").toLowerCase() !== "ready" ||
        !row.instrument_maturity_date ||
        !editableCurveIds.includes(String(row.curve_identifier ?? ""))
      ) continue;
      const key = [
        row.curve_identifier,
        row.portfolio_uid ?? row.portfolio_identifier ?? row.portfolio_name,
        row.asset_identifier,
        row.instrument_maturity_date,
      ].map(String).join(":");
      const value = Number(row.instrument_yield);
      const available =
        String(row.instrument_yield_status ?? "").toLowerCase() === "available" &&
        row.instrument_yield != null &&
        row.instrument_yield !== "" &&
        Number.isFinite(value);
      availability.set(key, Boolean(availability.get(key)) || available);
    }
    return {
      available: [...availability.values()].filter(Boolean).length,
      missing: [...availability.values()].filter((value) => !value).length,
    };
  }, [editableCurveIds, portfolioPlotRows]);
  const outputFrames = Object.keys(scenarioResult?.frames ?? {}).filter(
    (key) => !DEDICATED_CURVE_FRAMES.has(key),
  );
  const selectedOutputFrame = outputFrames.includes(activeFrame)
    ? activeFrame
    : outputFrames[0];

  const preparePending = curveWorkflow.pendingStages.includes("curve-prepare");
  const calculatePending = curveWorkflow.pendingStages.includes("curve-scenario");
  const yieldsPending = curveWorkflow.pendingStages.includes("pricing");
  const yieldsError = curveWorkflow.stageErrors.pricing;
  const portfolioReadiness = useMemo(
    () => portfolioWeightReadiness(
      selectedPortfolioRows,
      latestWeightRows,
      curveWorkflow.completedStages.includes("pricing"),
    ),
    [
      curveWorkflow.completedStages,
      latestWeightRows,
      selectedPortfolioRows,
    ],
  );
  const portfolioLoadError = yieldsError && !selectedPortfoliosFrame;

  const updateCurveBump = useCallback((curve: string, bump: CurveBump) => {
    const nextBumps = { ...bumpsRef.current, [curve]: normalizeCurveBump(bump) };
    bumpsRef.current = nextBumps;
    setBumps(nextBumps);
    saveShockStudioDraft({
      ...requestBody(PREPARE_CURVE_SECTIONS),
      curve_bumps: nextBumps,
    });
  }, [requestBody, saveShockStudioDraft]);

  const prepareWithSupplementalCurves = useCallback((supplementalCurves: string[]) => {
    const body = {
      ...requestBody(PREPARE_CURVE_SECTIONS),
      additional_curve_identifiers: supplementalCurves,
    };
    void prepareShockStudio(body).then(ensureBumpEditors).catch(() => undefined);
  }, [ensureBumpEditors, prepareShockStudio, requestBody]);

  const addCurve = (identifier: string) => {
    const normalized = identifier.trim();
    if (!normalized) return;
    const next = additionalCurves.includes(normalized)
      ? additionalCurves
      : [...additionalCurves, normalized];
    setAdditionalCurves(next);
    setBumps((current) => ({
      ...current,
      [normalized]: current[normalized] ?? { parallel_bp: 0, keyrate_bp: {} },
    }));
    prepareWithSupplementalCurves(next);
  };

  const removeAdditionalCurve = (identifier: string) => {
    const nextAdditional = additionalCurves.filter((curve) => curve !== identifier);
    setAdditionalCurves(nextAdditional);
    setBumps((current) => {
      const next = { ...current };
      delete next[identifier];
      return next;
    });
    prepareWithSupplementalCurves(nextAdditional);
  };

  const handlePortfolioYieldAction = () => {
    if (yieldsPending) return;
    if (yieldsError || !portfolioYieldAvailability.available) {
      void refreshCurveYields();
      return;
    }
    setShowPortfolioYields((visible) => !visible);
  };

  if (!selection.groupUids.length) {
    return (
      <>
        <ShockStudioPageHeader />
        <div className="shock-studio-stack">
          <EmptyState>Select a portfolio group to resolve its pricing-curve universe.</EmptyState>
        </div>
      </>
    );
  }

  if (portfolioLoadError) {
    return (
      <>
        <ShockStudioPageHeader />
        <div className="shock-studio-stack">
          <Panel
            title="Portfolio availability could not be loaded"
            note="Shock Studio has not classified this universe as empty; the portfolio request failed."
          >
            <QueryMessage error={new Error(portfolioLoadError)} />
          </Panel>
        </div>
      </>
    );
  }

  if (portfolioReadiness.status === "loading") {
    return (
      <>
        <ShockStudioPageHeader />
        <div className="shock-studio-stack">
          <Panel title="Loading selected portfolios">
            <QueryMessage loading message="Checking portfolio and weight availability…" />
          </Panel>
        </div>
      </>
    );
  }

  if (portfolioReadiness.status === "no-portfolios") {
    return (
      <>
        <ShockStudioPageHeader />
        <div className="shock-studio-stack">
          <Panel
            title="No portfolios in the selected universe"
            note="The universe selection is valid, but it currently contains no portfolios."
          >
            <EmptyState>
              Add portfolios to this universe or select another universe before opening Shock
              Studio. No analysis functionality has been removed.
            </EmptyState>
          </Panel>
        </div>
      </>
    );
  }

  if (portfolioReadiness.status === "no-weights") {
    return (
      <>
        <ShockStudioPageHeader />
        <div className="shock-studio-stack">
          <PortfolioWeightsUnavailablePanel
            portfolios={portfolioReadiness.portfoliosWithoutWeights}
          />
        </div>
      </>
    );
  }

  return (
    <>
      <ShockStudioPageHeader />
      <div className="shock-studio-stack">
      {portfolioReadiness.portfoliosWithoutWeights.length > 0 && (
        <PortfolioWeightsUnavailablePanel
          portfolios={portfolioReadiness.portfoliosWithoutWeights}
          partial
        />
      )}

      {selection.groupUids.length > 0 && (
        <Panel
          title="Portfolio curve shape editor"
          note="All portfolio-linked construction yields share one chart. Every shockable curve can be shifted, shaped, and dragged independently; observed portfolio yields can be plotted at instrument maturity."
          actions={
            <div className="inline-actions">
              <button
                className="button ghost compact-button"
                onClick={() => prepareCurves()}
                disabled={preparePending}
              >
                <RefreshCw size={13} /> Refresh nodes
              </button>
            </div>
          }
        >
          <QueryMessage
            error={
              curveWorkflow.stageErrors["curve-prepare"] && !baseNodeRows.length
                ? new Error(curveWorkflow.stageErrors["curve-prepare"])
                : null
            }
            loading={preparePending && !baseNodeRows.length}
            message="Resolving construction nodes…"
          />
          {baseNodeRows.length > 0 && editableCurveIds.length > 0 && (
            <>
              <CurveShapeControls
                curves={editableCurves}
                rows={baseNodeRows}
                bumps={bumps}
                onCurveBumpChange={updateCurveBump}
              />
              <div className="curve-plot-stack">
                <div className="curve-chart-toolbar">
                  <div className="curve-chart-statuses">
                    {!preparePending && resolution?.tone === "success" && (
                      <span className="curve-inline-status is-success">
                        <CheckCircle2 size={13} /> Curve universe ready
                      </span>
                    )}
                    <span
                      className={`curve-inline-status ${
                        yieldsError ? "is-danger" : yieldsPending ? "is-loading" : ""
                      }`}
                    >
                      {yieldsPending && <LoaderCircle size={13} aria-hidden="true" />}
                      {yieldsError
                        ? "Portfolio yields failed to load"
                        : yieldsPending
                          ? "Loading portfolio yields"
                          : `${portfolioYieldAvailability.available} portfolio yield${portfolioYieldAvailability.available === 1 ? "" : "s"} ready${portfolioYieldAvailability.missing ? ` · ${portfolioYieldAvailability.missing} missing` : ""}`}
                    </span>
                  </div>
                  <button
                    className={`button compact-button ${showPortfolioYields ? "secondary" : ""} ${yieldsPending ? "is-loading" : ""}`}
                    onClick={handlePortfolioYieldAction}
                    disabled={yieldsPending}
                    aria-busy={yieldsPending || undefined}
                    aria-pressed={showPortfolioYields}
                    title={yieldsError || !portfolioYieldAvailability.available
                      ? "Retry the shared portfolio-yield request"
                      : "Plot every available portfolio instrument yield on its linked curve"}
                  >
                    {yieldsPending ? (
                      <LoaderCircle size={13} aria-hidden="true" />
                    ) : yieldsError || !portfolioYieldAvailability.available ? (
                      <RefreshCw size={13} />
                    ) : (
                      <MapPin size={13} />
                    )}
                    {yieldsPending
                      ? "Loading yields"
                      : yieldsError || !portfolioYieldAvailability.available
                        ? "Retry portfolio yields"
                        : showPortfolioYields
                          ? "Hide portfolio yields"
                          : "Plot portfolio yields"}
                    {portfolioYieldAvailability.available > 0 && (
                      <span className="button-count">{portfolioYieldAvailability.available}</span>
                    )}
                  </button>
                </div>
                <CurveKeyNodesChart
                  baseFrame={baseNodesFrame}
                  editableCurves={editableCurveIds}
                  curveBumps={bumps}
                  instrumentRows={showPortfolioYields ? portfolioPlotRows : []}
                  onCurveBumpChange={updateCurveBump}
                />
              </div>
            </>
          )}
          {!preparePending && currentUniverseResult && !baseNodeRows.length && (
            <EmptyState>
              No persisted construction nodes were resolved for this portfolio universe.
            </EmptyState>
          )}
          {baseNodeRows.length > 0 && editableCurveIds.length === 0 && (
            <EmptyState>No yield-native construction nodes are shockable in this universe.</EmptyState>
          )}
          {preparePending && baseNodeRows.length > 0 && (
            <div className="panel-note curve-refresh-note">Refreshing nodes in the background…</div>
          )}
          {!preparePending && resolution && resolution.tone !== "success" && (
            <CurveResolutionBanner
              presentation={resolution}
              diagnostic={resolutionError}
              showingPreviousUniverse={false}
            />
          )}
        </Panel>
      )}

      <Panel
        title="Curve universe and scenario configuration"
        note="Portfolio-linked curves are selected from instrument pricing relationships. Add curve searches the registry only for explicit supplemental analysis."
        actions={
          <AddCurveSelector
            selected={curveIds}
            onAdd={addCurve}
            disabled={
              !selection.groupUids.length ||
              curveWorkflow.pendingStages.includes("portfolio-links")
            }
          />
        }
      >
        <div className="form-grid">
          <label className="field">
            Portfolio notional
            <input
              className="input"
              type="number"
              min={1}
              value={notional}
              onChange={(event) => setNotional(Number(event.target.value))}
            />
          </label>
          <label className="field">
            Valuation date
            <input
              className="input"
              type="date"
              value={valuationDate}
              onChange={(event) => setValuationDate(event.target.value)}
            />
          </label>
          <label className="field">
            Market data set
            <select
              className="select"
              value={marketDataSet}
              onChange={(event) => setMarketDataSet(event.target.value)}
            >
              {marketSetsFrame?.rows.map((row) => (
                <option key={String(row.set_key)} value={String(row.set_key)}>
                  {String(row.display_name ?? row.set_key)}
                </option>
              ))}
              {!marketSetsFrame?.rows.length && <option value="default">default</option>}
            </select>
          </label>
          <label className="field">
            Scenario name
            <input
              className="input"
              value={scenarioName}
              onChange={(event) => setScenarioName(event.target.value)}
            />
          </label>
          <label className="field">
            Carry days
            <input
              className="input"
              type="number"
              min={0}
              max={3660}
              value={carryDays}
              onChange={(event) => setCarryDays(Number(event.target.value))}
            />
          </label>
          <label className="field">
            <span>Curve observation</span>
            <span className="chip">
              <input
                type="checkbox"
                checked={useLatestCurve}
                onChange={(event) => setUseLatestCurve(event.target.checked)}
              />{" "}
              latest available (recommended)
            </span>
          </label>
        </div>
        <div className="curve-configuration" aria-label="Selected curve configuration">
          <div className="curve-configuration-heading">
            <div>
              <strong>Selected curves</strong>
              <span>Portfolio relationships are locked; user-added curves can be removed.</span>
            </div>
            <span className="chip">{curveConfiguration.length} curves</span>
          </div>
          <QueryMessage
            error={
              curveWorkflow.stageErrors["portfolio-links"]
                ? new Error(curveWorkflow.stageErrors["portfolio-links"])
                : null
            }
            loading={curveWorkflow.pendingStages.includes("portfolio-links")}
            message="Discovering portfolio-linked curves…"
          />
          {!curveWorkflow.pendingStages.includes("portfolio-links") &&
            !curveConfiguration.length && selection.groupUids.length > 0 && (
              <EmptyState>
                No curve binding is linked to the current portfolio instruments. Use Add curve
                only if you want a supplemental curve.
              </EmptyState>
            )}
          {curveConfiguration.length > 0 && (
            <div className="curve-universe-list">
              {curveConfiguration.map((curve) => (
                <article
                  className="curve-summary-row"
                  data-status={curve.status}
                  key={curve.identifier}
                >
                  <span className="curve-status-dot" aria-hidden="true" />
                  <div className="curve-summary-identity">
                    <strong>{curve.displayName}</strong>
                    <code>{curve.identifier}</code>
                  </div>
                  <div className="curve-summary-tags">
                    <span className="chip">{curve.source}</span>
                    {curve.currency && <span className="chip">{curve.currency}</span>}
                    <span className="chip">{curve.status}</span>
                  </div>
                  <div className="curve-summary-metrics">
                    <span><strong>{curve.portfolioCount}</strong> portfolios</span>
                    <span><strong>{curve.instrumentCount}</strong> instruments</span>
                    <span>Effective <strong>{formatDate(curve.effectiveDate)}</strong></span>
                  </div>
                  <div className="curve-summary-detail">
                    {curve.roles.length ? `Roles: ${curve.roles.join(", ")}` : "Supplemental curve"}
                    {curve.message && curve.status !== "ready" && (
                      <span className="danger"> · {curve.message}</span>
                    )}
                  </div>
                  {curve.removable && (
                    <button
                      className="button ghost compact-button"
                      aria-label={`Remove supplemental curve ${curve.identifier}`}
                      onClick={() => removeAdditionalCurve(curve.identifier)}
                    >
                      <X size={14} />
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
        <div className="inline-actions" style={{ marginTop: 12 }}>
          <button
            className="button secondary"
            onClick={() => prepareCurves()}
            disabled={!selection.groupUids.length || preparePending}
          >
            <RefreshCw size={14} /> {universeDirty ? "Update universe" : "Refresh universe"}
          </button>
          <button
            className="button"
            onClick={calculateScenario}
            disabled={
              !selection.groupUids.length ||
              calculatePending ||
              preparePending ||
              !universeRows.length
            }
          >
            <Calculator size={14} /> Run scenario
          </button>
        </div>
        {universeDirty && (
          <div className="inline-notice is-warning" style={{ marginTop: 10 }}>
            <AlertTriangle size={14} />
            <div><strong>Universe inputs changed</strong><span>The displayed curves remain the last resolved universe until you select Update universe.</span></div>
          </div>
        )}
      </Panel>

      {frameRows(currentUniverseResult?.frames.pricing_errors).length > 0 && (
        <CollapsiblePanel
          title="Curve resolution diagnostics"
          note="These are the exact backend stages that prevented or partially completed portfolio-to-curve resolution. They do not mean the curve registry is empty."
          badge={`${frameRows(currentUniverseResult?.frames.pricing_errors).length} rows`}
        >
          <FrameGrid
            frame={currentUniverseResult?.frames.pricing_errors}
            filename="curve-resolution-errors.csv"
            height={260}
          />
        </CollapsiblePanel>
      )}

      {universeRows.length > 0 && (
        <>
          <CollapsiblePanel
            title="Construction node detail"
            note="Every row is one persisted key node. Quote type, unit, helper type, pillar, key rate, and shockability remain explicit."
            badge={`${baseNodeRows.length} rows`}
          >
            <FrameGrid
              frame={baseNodesFrame}
              filename="curve-construction-nodes.csv"
              height={420}
            />
          </CollapsiblePanel>
          <CollapsiblePanel
            title="Curve universe detail"
            note="Registry, source, curve construction, freshness, and usage metadata"
            badge={`${universeRows.length} rows`}
          >
            <FrameGrid frame={universeFrame} filename="curve-universe.csv" />
          </CollapsiblePanel>
          <CollapsiblePanel
            title="Portfolio-to-curve routing"
            note="Every selected portfolio instrument and the pricing role that caused its curve requirement"
            badge={`${frameRows(requirementsFrame).length} rows`}
          >
            <FrameGrid frame={requirementsFrame} filename="portfolio-curve-requirements.csv" />
          </CollapsiblePanel>
        </>
      )}

      <QueryMessage
        error={
          curveWorkflow.stageErrors["curve-scenario"]
            ? new Error(curveWorkflow.stageErrors["curve-scenario"])
            : null
        }
        loading={calculatePending}
        message="Running base and shocked portfolio valuation…"
      />
      {scenarioResult && (
        <>
          <KpiGrid
            values={{
              base_price: scenarioResult.total_base_price,
              scenario_price: scenarioResult.total_scenario_price,
              impact:
                scenarioResult.total_base_price != null &&
                scenarioResult.total_scenario_price != null
                  ? scenarioResult.total_scenario_price - scenarioResult.total_base_price
                  : null,
            }}
          />
          <CollapsiblePanel
            title="Scenario output frames"
            note="Portfolio impacts and valuation diagnostics from the last explicit scenario run."
            badge={`${outputFrames.length} frames`}
            actions={
              <button className="button secondary" onClick={calculateScenario}>
                <RefreshCw size={14} /> Recalculate
              </button>
            }
          >
            <div className="tabs">
              {outputFrames.map((key) => (
                <button
                  className="tab"
                  data-active={key === selectedOutputFrame}
                  key={key}
                  onClick={() => setActiveFrame(key)}
                >
                  {key.replaceAll("_", " ")}
                </button>
              ))}
            </div>
            {selectedOutputFrame && (
              <FrameGrid
                frame={scenarioResult.frames[selectedOutputFrame]}
                filename={`${selectedOutputFrame}.csv`}
              />
            )}
          </CollapsiblePanel>
        </>
      )}
      </div>
    </>
  );
}

function ShockStudioPageHeader() {
  return (
    <PageHeader
      eyebrow="Portfolio analytics"
      title="Shock Studio"
      description="Inspect the exact pricing-curve universe, add supplemental curves, design curve-specific shocks, and measure portfolio impact."
    />
  );
}

function PortfolioWeightsUnavailablePanel({
  portfolios,
  partial = false,
}: {
  portfolios: PortfolioWithoutWeights[];
  partial?: boolean;
}) {
  return (
    <Panel
      title={partial
        ? "Some portfolios have no published weights"
        : "Portfolios are present, but weights are unavailable"}
      note={partial
        ? "Weighted portfolios continue through Shock Studio normally. The portfolios below remain visible but are excluded because they have no positions to resolve."
        : "These portfolios remain part of the selected universe, but Shock Studio cannot resolve their instruments or pricing curves until weights are published."}
    >
      <div className="portfolio-weight-status-list" aria-label="Portfolios without weights">
        {portfolios.map((portfolio) => (
          <article
            className="portfolio-weight-status-row"
            key={portfolio.uid || portfolio.identifier}
          >
            <AlertTriangle size={16} aria-hidden="true" />
            <div className="portfolio-weight-status-identity">
              <strong>{portfolio.label}</strong>
              {portfolio.identifier !== portfolio.label && <code>{portfolio.identifier}</code>}
            </div>
            <span className="chip">No published weights</span>
            <div className="portfolio-weight-status-reason">{portfolio.reason}</div>
          </article>
        ))}
      </div>
    </Panel>
  );
}

function AddCurveSelector({
  selected,
  onAdd,
  disabled = false,
}: {
  selected: string[];
  onAdd: (identifier: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(handle);
  }, [search]);
  const curves = usePricingCurveSearch(debouncedSearch, open);

  const select = (identifier: string) => {
    onAdd(identifier);
    setSearch("");
    setDebouncedSearch("");
    setOpen(false);
  };

  if (!open) {
    return (
      <button className="button secondary" onClick={() => setOpen(true)} disabled={disabled}>
        <Plus size={14} /> Add curve
      </button>
    );
  }

  return (
    <div className="curve-search">
      <div className="inline-actions">
        <Search size={14} />
        <input
          className="input"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Curve identifier…"
          aria-label="Search pricing curves"
          autoFocus
        />
        <button className="button ghost" onClick={() => setOpen(false)} aria-label="Close curve search">
          <X size={14} />
        </button>
      </div>
      {debouncedSearch && (
        <div className="curve-search-results" role="listbox">
          {curves.isFetching && <div className="search-message muted">Searching curves…</div>}
          {curves.error && <div className="search-message danger">{curves.error.message}</div>}
          {!curves.isFetching && curves.data?.rows.length === 0 && (
            <div className="search-message muted">No active curves match.</div>
          )}
          {curves.data?.rows.map((row) => {
            const identifier = String(row.curve_identifier ?? "");
            return (
              <button
                className="search-row"
                key={identifier}
                onClick={() => select(identifier)}
                disabled={!identifier || selected.includes(identifier)}
                role="option"
                aria-selected={selected.includes(identifier)}
              >
                <span>
                  <strong>{String(row.display_name ?? identifier)}</strong>
                  <small>{identifier}</small>
                </span>
                <span className="muted">
                  {String(row.currency_code ?? "—")} · {String(row.curve_type ?? "curve")}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

type CurveConfigurationRow = {
  identifier: string;
  displayName: string;
  source: "Portfolio" | "Added";
  status: string;
  currency: string | null;
  portfolioCount: number;
  instrumentCount: number;
  roles: string[];
  effectiveDate: unknown;
  message: string | null;
  removable: boolean;
};

export function buildCurveConfiguration(
  portfolioLinks: Record<string, unknown>[],
  resolvedUniverse: Record<string, unknown>[],
  additionalCurves: string[],
): CurveConfigurationRow[] {
  const universeByIdentifier = new Map(
    resolvedUniverse
      .map((row) => [String(row.curve_identifier ?? "").trim(), row] as const)
      .filter(([identifier]) => Boolean(identifier)),
  );
  const linkedByIdentifier = new Map<string, Record<string, unknown>[]>();
  for (const row of portfolioLinks) {
    const identifier = String(row.curve_identifier ?? "").trim();
    if (!identifier || String(row.status ?? "").toLowerCase() !== "ready") continue;
    if (!linkedByIdentifier.has(identifier)) linkedByIdentifier.set(identifier, []);
    linkedByIdentifier.get(identifier)!.push(row);
  }

  const rows: CurveConfigurationRow[] = [];
  for (const [identifier, links] of linkedByIdentifier) {
    const resolved = universeByIdentifier.get(identifier);
    const portfolios = new Set(
      links.map((row) =>
        String(row.portfolio_uid ?? row.portfolio_identifier ?? row.portfolio_name ?? ""),
      ).filter(Boolean),
    );
    const instruments = new Set(
      links.map((row) =>
        `${String(row.portfolio_uid ?? row.portfolio_identifier ?? "")}:${String(row.asset_identifier ?? "")}`,
      ).filter((value) => !value.endsWith(":")),
    );
    rows.push({
      identifier,
      displayName: String(
        links[0].curve_display_name ?? resolved?.display_name ?? identifier,
      ),
      source: "Portfolio",
      status: String(resolved?.status ?? "linked"),
      currency: nullableString(links[0].currency_code ?? resolved?.currency_code),
      portfolioCount: portfolios.size,
      instrumentCount: instruments.size,
      roles: [...new Set(links.map((row) => String(row.role_key ?? "")).filter(Boolean))],
      effectiveDate: resolved?.effective_curve_date,
      message: nullableString(resolved?.message),
      removable: false,
    });
  }

  for (const identifier of [...new Set(additionalCurves.map((value) => value.trim()).filter(Boolean))]) {
    if (linkedByIdentifier.has(identifier)) continue;
    const resolved = universeByIdentifier.get(identifier);
    rows.push({
      identifier,
      displayName: String(resolved?.display_name ?? identifier),
      source: "Added",
      status: String(resolved?.status ?? "loading"),
      currency: nullableString(resolved?.currency_code),
      portfolioCount: 0,
      instrumentCount: 0,
      roles: [],
      effectiveDate: resolved?.effective_curve_date,
      message: nullableString(resolved?.message),
      removable: true,
    });
  }

  return rows.sort((left, right) =>
    `${left.source === "Portfolio" ? 0 : 1}:${left.displayName}`.localeCompare(
      `${right.source === "Portfolio" ? 0 : 1}:${right.displayName}`,
    ),
  );
}

function nullableString(value: unknown): string | null {
  if (value == null || String(value).trim() === "") return null;
  return String(value);
}

function CurveResolutionBanner({
  presentation,
  diagnostic,
  showingPreviousUniverse,
}: {
  presentation: CurveResolutionPresentation;
  diagnostic: string | null;
  showingPreviousUniverse: boolean;
}) {
  const Icon =
    presentation.tone === "success"
      ? CheckCircle2
      : presentation.tone === "danger" || presentation.tone === "warning"
        ? AlertTriangle
        : Info;
  return (
    <div className={`inline-notice is-${presentation.tone}`} role="status">
      <Icon size={16} />
      <div>
        <strong>{presentation.title}</strong>
        <span>{diagnostic ?? presentation.message}</span>
        {showingPreviousUniverse && (
          <span>The cards and charts below are the last successfully resolved universe.</span>
        )}
      </div>
    </div>
  );
}

function formatDate(value: unknown): string {
  if (value == null || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.valueOf())
    ? String(value)
    : new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "short",
        day: "2-digit",
      }).format(date);
}

function universeKeyForRequest(request: CurveScenarioRequest): string {
  return JSON.stringify({
    groups: request.group_uids,
    portfolios: request.portfolio_uids,
    valuationDate: request.valuation_date,
    marketDataSet: request.market_data_set,
    useLatestCurve: request.use_latest_curve_observation,
    additionalCurves: request.additional_curve_identifiers,
    curveBumps: request.curve_bumps,
    scenarioName: request.scenario_name,
  });
}
