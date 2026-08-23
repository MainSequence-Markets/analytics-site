import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  beginApiRequest,
  completeApiRequest,
  describeApiRequest,
  failApiRequest,
  getRequestLogSnapshot,
  resetRequestLog,
  retryApiRequest,
  summarizeRequestBody,
} from "./request-log";

describe("request debug log", () => {
  beforeEach(() => {
    resetRequestLog();
    vi.useRealTimers();
  });

  it("records a request lifecycle and duration", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-17T12:00:00Z"));
    const id = beginApiRequest({ method: "GET", path: "/groups?query=DEUDA" });

    expect(getRequestLogSnapshot().entries[0]).toMatchObject({
      id,
      method: "GET",
      path: "/groups?query=DEUDA",
      label: "/groups?query=DEUDA",
      status: "pending",
    });

    vi.advanceTimersByTime(42);
    completeApiRequest(id, 200);

    expect(getRequestLogSnapshot().entries[0]).toMatchObject({
      status: "success",
      httpStatus: 200,
      durationMs: 42,
    });
  });

  it("records failed requests", () => {
    const id = beginApiRequest({ method: "POST", path: "/snapshot" });
    failApiRequest(id, new Error("Markets runtime is attaching"), 503);

    expect(getRequestLogSnapshot().entries[0]).toMatchObject({
      status: "error",
      httpStatus: 503,
      error: "Markets runtime is attaching",
    });
  });

  it("records a temporary service response as retrying instead of failed", () => {
    const id = beginApiRequest({
      method: "GET",
      path: "/workspace/portfolio-analytics/runtime/status?wait_for=pricing",
    });
    retryApiRequest(id, new Error("Markets runtime is attaching"), 503);

    expect(getRequestLogSnapshot().entries[0]).toMatchObject({
      status: "retrying",
      httpStatus: 503,
      error: "Markets runtime is attaching",
    });
  });

  it("redacts sensitive request fields", () => {
    expect(
      summarizeRequestBody(JSON.stringify({ group_uid: "group-1", access_token: "private" })),
    ).toContain('"access_token": "[REDACTED]"');
    expect(
      summarizeRequestBody(JSON.stringify({ group_uid: "group-1", access_token: "private" })),
    ).not.toContain("private");
  });

  it("distinguishes core, pricing, and market-data requests", () => {
    expect(
      describeApiRequest("/workspace/portfolio-analytics/runtime/status"),
    ).toBe("Runtime warmup");
    expect(
      describeApiRequest(
        "/workspace/portfolio-analytics/runtime/status?wait_for=pricing&wait_timeout_seconds=30",
      ),
    ).toBe("Pricing runtime readiness");
    expect(
      describeApiRequest(
        "/workspace/portfolio-analytics/snapshot",
        JSON.stringify({
          sections: ["overview", "holdings", "performance", "token_exposures", "relative"],
        }),
      ),
    ).toBe("Core snapshot · overview, holdings, performance, token_exposures, relative");
    expect(
      describeApiRequest(
        "/workspace/portfolio-analytics/snapshot",
        JSON.stringify({ sections: ["maturity_exposures"] }),
      ),
    ).toBe("Pricing snapshot · maturity_exposures");
    expect(
      describeApiRequest("/workspace/portfolio-analytics/market-data-sets", "{}"),
    ).toBe("Pricing market-data sets");
  });
});
