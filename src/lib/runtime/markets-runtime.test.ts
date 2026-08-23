import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  coreApiGet,
  pricingApiPost,
  resetMarketsRuntimeReadiness,
  startSharedRuntimeWarmup,
} from "./markets-runtime";

describe("shared pricing runtime readiness", () => {
  beforeEach(() => {
    resetMarketsRuntimeReadiness();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.stubEnv("VITE_STANDALONE_API_PROXY", "true");
    vi.useRealTimers();
  });

  it("deduplicates warmup and pricing readiness across consumers", async () => {
    vi.useFakeTimers();
    let readinessAttempts = 0;
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("runtime/status") && !url.includes("wait_for")) {
        return Promise.resolve(response(200, runtimeStatus("starting")));
      }
      if (url.includes("wait_for=pricing")) {
        readinessAttempts += 1;
        if (readinessAttempts === 1) {
          return Promise.resolve(
            response(503, { detail: "Pricing runtime is still starting" }, "2"),
          );
        }
        return Promise.resolve(response(200, runtimeStatus("ready")));
      }
      return Promise.resolve(response(200, { status: "ready", frames: {} }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const warmupA = startSharedRuntimeWarmup();
    const warmupB = startSharedRuntimeWarmup();
    expect(warmupA).toBe(warmupB);

    const pricingA = pricingApiPost("/workspace/portfolio-analytics/snapshot", {});
    const pricingB = pricingApiPost(
      "/workspace/portfolio-analytics/market-data-sets",
      {},
    );
    await vi.advanceTimersByTimeAsync(0);

    expect(readinessAttempts).toBe(1);
    expect(postPaths(fetchMock)).toEqual([]);

    await vi.advanceTimersByTimeAsync(1_999);
    expect(readinessAttempts).toBe(1);

    await vi.advanceTimersByTimeAsync(1);
    await Promise.all([pricingA, pricingB]);

    expect(readinessAttempts).toBe(2);
    expect(runtimePaths(fetchMock).filter((path) => !path.includes("wait_for"))).toHaveLength(2);
    expect(postPaths(fetchMock)).toEqual([
      "/__local_api/workspace/portfolio-analytics/snapshot",
      "/__local_api/workspace/portfolio-analytics/market-data-sets",
    ]);
  });

  it("fails immediately when the proxy cannot reach the backend", async () => {
    let initialAttempts = 0;
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("runtime/status") && !url.includes("wait_for")) {
        initialAttempts += 1;
        return Promise.resolve(
          response(503, {
            detail: "Backend API is not reachable",
            code: "backend_unreachable",
          }),
        );
      }
      if (url.includes("wait_for=pricing")) {
        return Promise.resolve(response(200, runtimeStatus("ready")));
      }
      return Promise.resolve(response(200, { status: "ready", frames: {} }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const request = pricingApiPost(
      "/workspace/portfolio-analytics/curve-scenario/run",
      {},
    );
    await expect(request).rejects.toThrow("Backend API is not reachable");
    expect(initialAttempts).toBe(1);
    expect(postPaths(fetchMock)).toEqual([]);
    expect(runtimePaths(fetchMock)).toHaveLength(1);
  });

  it("waits for core readiness before issuing a Bonds request", async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("runtime/status") && !url.includes("wait_for")) {
        return Promise.resolve(response(200, runtimeStatus("starting")));
      }
      if (url.includes("wait_for=core")) {
        return Promise.resolve(response(200, {
          ...runtimeStatus("starting"),
          core_status: "ready",
        }));
      }
      return Promise.resolve(response(200, { providers: ["valmer"] }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await coreApiGet("/workspace/fixed-income-analytics/bonds/filters", { provider: "valmer" });

    expect(runtimePaths(fetchMock)).toHaveLength(2);
    expect(String(fetchMock.mock.calls[2][0])).toContain(
      "/workspace/fixed-income-analytics/bonds/filters?provider=valmer",
    );
  });
});

function runtimeStatus(status: "starting" | "ready") {
  const coreStatus = status === "ready" ? "ready" : "starting";
  return {
    status,
    core_status: coreStatus,
    message: status,
    elapsed_seconds: 1,
    stages: [
      {
        key: "core",
        label: "Markets and portfolio data",
        status: coreStatus,
        detail: coreStatus === "ready" ? "Attached 2 registered MetaTables." : "Resolving and attaching 2 registered MetaTables.",
        model_count: 2,
        models: ["AssetTable", "PortfolioTable"],
        elapsed_seconds: 1,
      },
      {
        key: "pricing",
        label: "Pricing and curves",
        status,
        detail: status === "ready" ? "Attached 2 registered MetaTables." : "Resolving and attaching 2 registered MetaTables.",
        model_count: 2,
        models: ["CurveTable", "DiscountCurvesStorage"],
        elapsed_seconds: 1,
      },
    ],
  };
}

function response(status: number, payload: unknown, retryAfter?: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => name.toLowerCase() === "retry-after" ? retryAfter ?? null : null },
    json: async () => payload,
  } as unknown as Response;
}

function runtimePaths(fetchMock: ReturnType<typeof vi.fn>): string[] {
  return fetchMock.mock.calls
    .map((call) => String(call[0]))
    .filter((path) => path.includes("runtime/status"));
}

function postPaths(fetchMock: ReturnType<typeof vi.fn>): string[] {
  return fetchMock.mock.calls
    .filter((call) => call[1]?.method === "POST")
    .map((call) => String(call[0]));
}
