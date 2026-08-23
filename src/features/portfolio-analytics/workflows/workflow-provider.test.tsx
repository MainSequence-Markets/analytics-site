import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { TabularFrame } from "@/lib/api/types";
import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";

import {
  AnalysisWorkflowProvider,
  mergeCurveResponseFrames,
  useAnalysisWorkspaces,
} from "./workflow-provider";

const requests = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  pricingApiPost: vi.fn(),
  startSharedRuntimeWarmup: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  apiGet: requests.apiGet,
  apiPost: requests.apiPost,
}));

vi.mock("@/lib/runtime/markets-runtime", () => ({
  pricingApiPost: requests.pricingApiPost,
  startSharedRuntimeWarmup: requests.startSharedRuntimeWarmup,
}));

describe("selection-owned analysis workspaces", () => {
  beforeAll(() => installLocalStorage());

  beforeEach(() => {
    window.localStorage.clear();
    requests.apiGet.mockReset();
    requests.apiPost.mockReset();
    requests.pricingApiPost.mockReset();
    requests.startSharedRuntimeWarmup.mockReset();
    const pending = new Promise<never>(() => undefined);
    requests.apiPost.mockReturnValue(pending);
    requests.pricingApiPost.mockReturnValue(pending);
    requests.startSharedRuntimeWarmup.mockResolvedValue({
      status: "starting",
      core_status: "starting",
      message: "starting",
      stages: [],
    });
    act(() => useActiveUniverseStore.getState().setSingleGroup(null));
  });

  afterEach(() => {
    cleanup();
    act(() => useActiveUniverseStore.getState().setSingleGroup(null));
  });

  it("schedules every independent baseline request once for a semantic selection", async () => {
    render(
      <AnalysisWorkflowProvider>
        <div>analysis consumer</div>
      </AnalysisWorkflowProvider>,
    );

    act(() => {
      useActiveUniverseStore.getState().setSingleGroup({
        uid: "group-1",
        label: "Peer funds",
      });
    });

    await waitFor(() => {
      expect(requests.apiPost).toHaveBeenCalledTimes(1);
      expect(requests.pricingApiPost).toHaveBeenCalledTimes(1);
    });

    expect(requests.apiPost).toHaveBeenCalledWith(
      "/workspace/portfolio-analytics/snapshot",
      expect.objectContaining({
        group_uids: ["group-1"],
        sections: [
          "overview",
          "holdings",
          "performance",
          "token_exposures",
          "relative",
        ],
      }),
      expect.any(AbortSignal),
    );
    expect(requests.pricingApiPost.mock.calls.map(([path]) => path)).toEqual([
      "/workspace/portfolio-analytics/snapshot",
    ]);
    expect(requests.pricingApiPost).toHaveBeenCalledWith(
      "/workspace/portfolio-analytics/snapshot",
      expect.objectContaining({ sections: ["holdings", "maturity_exposures"] }),
      expect.any(AbortSignal),
    );
    expect(requests.startSharedRuntimeWarmup).toHaveBeenCalledTimes(1);

    act(() => {
      useActiveUniverseStore.getState().setSingleGroup({
        uid: "group-1",
        label: "Peer funds",
      });
    });
    await new Promise((resolve) => window.setTimeout(resolve, 25));
    expect(requests.apiPost).toHaveBeenCalledTimes(1);
    expect(requests.pricingApiPost).toHaveBeenCalledTimes(1);
    expect(requests.startSharedRuntimeWarmup).toHaveBeenCalledTimes(1);
  });

  it("prepares the discovered curve universe with latest observation selected", async () => {
    const pending = new Promise<never>(() => undefined);
    requests.pricingApiPost.mockImplementation((path: string) => {
      if (path.endsWith("/market-data-sets")) {
        return Promise.resolve(
          frame(["set_key", "display_name"], [
            { set_key: "default", display_name: "Default pricing" },
          ]),
        );
      }
      if (path.endsWith("/curves/portfolio-links")) {
        return Promise.resolve(
          frame(
            ["curve_identifier", "status"],
            [{ curve_identifier: "MXN_GOVT", status: "ready" }],
          ),
        );
      }
      if (path.endsWith("/curve-scenario/prepare")) {
        return Promise.resolve({
          status: "ready",
          frames: {},
          resolution: null,
        });
      }
      return pending;
    });
    render(
      <AnalysisWorkflowProvider workspace="shock-studio">
        <div>curve consumer</div>
      </AnalysisWorkflowProvider>,
    );
    act(() => {
      useActiveUniverseStore.getState().setSingleGroup({ uid: "group-1", label: "Peer funds" });
    });

    await waitFor(() => {
      expect(
        requests.pricingApiPost.mock.calls.some(([path]) =>
          String(path).endsWith("/curve-scenario/prepare"),
        ),
      ).toBe(true);
    });
    const prepareCall = requests.pricingApiPost.mock.calls.find(([path]) =>
      String(path).endsWith("/curve-scenario/prepare"),
    );
    expect(prepareCall?.[1]).toMatchObject({
      group_uids: [],
      portfolio_uids: null,
      market_data_set: "default",
      scenario_name: "Curve node preview",
      additional_curve_identifiers: ["MXN_GOVT"],
      include_par_curve: false,
      use_latest_curve_observation: true,
      sections: ["curve_universe", "base_curve_nodes", "bumped_curve_nodes"],
    });
  });

  it("shares maturity yields and latest weights with Shock Studio", async () => {
    const pending = new Promise<never>(() => undefined);
    requests.pricingApiPost.mockImplementation((path: string) => {
      if (path.endsWith("/snapshot")) {
        return Promise.resolve({
          status: "ready",
          frames: {
            selected_portfolios: frame(
              ["portfolio_uid", "portfolio", "portfolio_identifier"],
              [{ portfolio_uid: "portfolio-1", portfolio: "APIBONO", portfolio_identifier: "APIBONO" }],
            ),
            latest_weights: frame(
              ["portfolio_uid", "portfolio_identifier", "asset_identifier", "weight"],
              [{ portfolio_uid: "portfolio-1", portfolio_identifier: "APIBONO", asset_identifier: "M_BONOS_311127", weight: 1 }],
            ),
            instrument_yields: frame(
              ["asset_identifier", "instrument_yield", "instrument_yield_status"],
              [{
                asset_identifier: "M_BONOS_311127",
                instrument_yield: 0.0875,
                instrument_yield_status: "available",
              }],
            ),
          },
        });
      }
      return pending;
    });

    function YieldConsumer() {
      const curveState = useAnalysisWorkspaces().workflows["shock-studio"];
      return (
        <>
          <span data-testid="curve-yield">
            {String(curveState.frames.instrument_yields?.rows[0]?.instrument_yield ?? "")}
          </span>
          <span data-testid="weight-asset">
            {String(curveState.frames.latest_weights?.rows[0]?.asset_identifier ?? "")}
          </span>
        </>
      );
    }

    const view = render(
      <AnalysisWorkflowProvider workspace="shock-studio">
        <YieldConsumer />
      </AnalysisWorkflowProvider>,
    );
    act(() => {
      useActiveUniverseStore.getState().setSingleGroup({ uid: "group-1", label: "Peer funds" });
    });

    await waitFor(() => {
      expect(view.getByTestId("curve-yield").textContent).toBe("0.0875");
      expect(view.getByTestId("weight-asset").textContent).toBe("M_BONOS_311127");
    });
  });

  it("keeps the valid curve preview visible when scenario valuation fails", () => {
    const baseNodes = frame(
      ["curve_identifier", "key_rate", "value"],
      [{ curve_identifier: "MXN_GOVT", key_rate: "5Y", value: 0.08 }],
    );
    const universe = frame(
      ["curve_identifier", "status"],
      [{ curve_identifier: "MXN_GOVT", status: "ready" }],
    );
    const pricingErrors = frame(
      ["stage", "message"],
      [{ stage: "pricing", message: "missing quote" }],
    );

    const merged = mergeCurveResponseFrames(
      { base_curve_nodes: baseNodes, curve_universe: universe },
      "curve-scenario",
      {
        status: "error",
        frames: {
          base_curve_nodes: frame([], []),
          curve_universe: frame([], []),
          pricing_errors: pricingErrors,
        },
      },
    );

    expect(merged.base_curve_nodes).toBe(baseNodes);
    expect(merged.curve_universe).toBe(universe);
    expect(merged.pricing_errors).toBe(pricingErrors);
  });

  it("keeps portfolio availability frames when curve preparation completes", () => {
    const selectedPortfolios = frame(
      ["portfolio_uid", "portfolio"],
      [{ portfolio_uid: "portfolio-1", portfolio: "APIBONO" }],
    );
    const latestWeights = frame(
      ["portfolio_uid", "asset_identifier"],
      [{ portfolio_uid: "portfolio-1", asset_identifier: "M_BONOS_311127" }],
    );

    const merged = mergeCurveResponseFrames(
      {
        selected_portfolios: selectedPortfolios,
        latest_weights: latestWeights,
      },
      "curve-prepare",
      { status: "ready", frames: {} },
    );

    expect(merged.selected_portfolios).toBe(selectedPortfolios);
    expect(merged.latest_weights).toBe(latestWeights);
  });

  it("clears the scenario pending stage when runtime readiness fails", async () => {
    const pending = new Promise<never>(() => undefined);
    requests.pricingApiPost.mockImplementation((path: string) => {
      if (path.endsWith("/curve-scenario/run")) {
        return Promise.reject(new Error("Backend API is not reachable"));
      }
      return pending;
    });
    act(() => {
      useActiveUniverseStore.getState().setSingleGroup({ uid: "group-1", label: "Peer funds" });
    });

    function ScenarioConsumer() {
      const { runCurveScenario, workflows } = useAnalysisWorkspaces();
      const curveState = workflows["shock-studio"];
      return (
        <>
          <button
            onClick={() => void runCurveScenario({
              group_uids: ["group-1"],
              portfolio_uids: null,
              portfolio_notional: 1_000_000,
              valuation_date: "2026-07-18",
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
            }).catch(() => undefined)}
          >
            Run scenario
          </button>
          <span data-testid="pending-stages">{curveState.pendingStages.join(",")}</span>
          <span data-testid="scenario-error">
            {curveState.stageErrors["curve-scenario"] ?? ""}
          </span>
        </>
      );
    }

    const view = render(
      <AnalysisWorkflowProvider workspace="shock-studio">
        <ScenarioConsumer />
      </AnalysisWorkflowProvider>,
    );
    await waitFor(() => expect(requests.startSharedRuntimeWarmup).toHaveBeenCalled());
    fireEvent.click(view.getByRole("button", { name: "Run scenario" }));

    await waitFor(() => {
      expect(view.getByTestId("pending-stages").textContent).not.toContain("curve-scenario");
      expect(view.getByTestId("scenario-error").textContent).toContain(
        "Backend API is not reachable",
      );
    });
  });
});

function frame(columns: string[], rows: Record<string, unknown>[]): TabularFrame {
  return { status: "ready", columns, rows };
}

function installLocalStorage(): void {
  const values = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      get length() {
        return values.size;
      },
      clear: () => values.clear(),
      getItem: (key: string) => values.get(key) ?? null,
      key: (index: number) => [...values.keys()][index] ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem: (key: string, value: string) => values.set(key, value),
    } satisfies Storage,
  });
}
