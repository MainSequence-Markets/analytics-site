import { describe, expect, it } from "vitest";

import type { RequestLogEntry } from "@/lib/debug/request-log";

import {
  calculatingNavigationHrefs,
  navigationHrefsForRequest,
  navigationHrefsForResource,
} from "./navigation-activity";

describe("navigation calculation activity", () => {
  it("maps snapshot sections to only the navigation surfaces being calculated", () => {
    expect(
      navigationHrefsForRequest(
        "/workspace/portfolio-analytics/snapshot",
        JSON.stringify({ sections: ["overview", "token_exposures"] }),
      ),
    ).toEqual(["/portfolio-analytics/overview", "/portfolio-analytics/exposures"]);
  });

  it("marks curve scenario runs as Shock Studio and Impact calculations", () => {
    expect(
      navigationHrefsForRequest(
        "/workspace/portfolio-analytics/curve-scenario/run",
      ),
    ).toEqual(["/portfolio-analytics/shock-studio", "/portfolio-analytics/scenario-impact"]);
  });

  it("marks Single Security while its valuation request is running", () => {
    expect(
      navigationHrefsForRequest("/workspace/single-security/valuation/run"),
    ).toEqual(["/single-security"]);
  });

  it("marks Index Studio for bootstrap and explicit preview work", () => {
    expect(navigationHrefsForRequest("/workspace/index-studio/assets/search")).toEqual([
      "/index-studio",
    ]);
    expect(navigationHrefsForResource(JSON.stringify(["index-studio", "preview"]))).toEqual([
      "/index-studio",
    ]);
  });

  it("keeps resource activity visible while a loader waits between network attempts", () => {
    expect(
      navigationHrefsForResource(
        JSON.stringify(["portfolio-analytics-snapshot", "maturity_exposures", { group_uids: ["g1"] }]),
      ),
    ).toEqual(["/portfolio-analytics/exposures"]);
    expect(navigationHrefsForResource(JSON.stringify(["single-security-valuation"]))).toEqual([
      "/single-security",
    ]);
  });

  it("ignores settled and global runtime requests", () => {
    const entries: RequestLogEntry[] = [
      requestEntry("success", "/workspace/portfolio-analytics/snapshot", {
        sections: ["holdings"],
      }),
      requestEntry("pending", "/workspace/portfolio-analytics/runtime/status"),
    ];

    expect([...calculatingNavigationHrefs(entries, [])]).toEqual([]);
  });

  it("combines pending mutations and in-flight resources without duplicate badges", () => {
    const entries = [
      requestEntry("pending", "/workspace/portfolio-analytics/curve-scenario/prepare"),
      requestEntry("pending", "/workspace/portfolio-analytics/curves/search"),
    ];
    const hrefs = calculatingNavigationHrefs(entries, [
      JSON.stringify(["pricing-curves-inventory"]),
    ]);

    expect([...hrefs]).toEqual(["/portfolio-analytics/shock-studio"]);
  });
});

function requestEntry(
  status: RequestLogEntry["status"],
  path: string,
  body?: unknown,
): RequestLogEntry {
  return {
    id: `${status}-${path}`,
    method: body ? "POST" : "GET",
    path,
    label: path,
    status,
    startedAt: 1,
    requestBody: body ? JSON.stringify(body) : undefined,
  };
}
