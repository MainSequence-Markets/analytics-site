import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { WorkflowCacheRecord } from "./workflow-storage";
import {
  ANALYSIS_WORKFLOWS,
  normalizeWorkflowSelection,
  readWorkflowRecord,
  workflowStorageKey,
  writeWorkflowRecord,
} from "./workflow-storage";

describe("workspace workflow localStorage", () => {
  beforeAll(() => {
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
  });
  beforeEach(() => window.localStorage.clear());

  it("uses one fixed slot per workflow instead of request-derived cache keys", () => {
    expect(ANALYSIS_WORKFLOWS.map(workflowStorageKey)).toEqual([
      "analytics-workspace:v1:workflow:portfolio-overview",
      "analytics-workspace:v1:workflow:portfolio-holdings",
      "analytics-workspace:v1:workflow:portfolio-performance",
      "analytics-workspace:v1:workflow:portfolio-exposures",
      "analytics-workspace:v1:workflow:portfolio-relative",
      "analytics-workspace:v1:workflow:portfolio-diagnostics",
      "analytics-workspace:v1:workflow:shock-studio",
    ]);
  });

  it("restores frames only for the exact selected group and portfolio subset", () => {
    const selection = { groupUids: ["group-1"], portfolioUids: ["p-1", "p-2"] };
    const record: WorkflowCacheRecord = {
      schemaVersion: 6,
      workflow: "holdings",
      selection,
      inputs: { include_asset_detail: true },
      status: "ready",
      completedStages: ["core"],
      frames: {
        latest_weights: {
          status: "ready",
          columns: ["portfolio_uid", "weight"],
          rows: [{ portfolio_uid: "p-1", weight: 1 }],
        },
      },
      savedAt: "2026-07-17T12:00:00Z",
    };

    expect(writeWorkflowRecord(record)).toBeUndefined();
    expect(readWorkflowRecord("holdings", selection).record).toEqual(record);
    expect(
      readWorkflowRecord("holdings", {
        groupUids: ["group-2"],
        portfolioUids: ["p-1", "p-2"],
      }).record,
    ).toBeUndefined();
  });

  it("normalizes portfolio ordering before matching persisted workflow data", () => {
    expect(
      normalizeWorkflowSelection({
        groupUids: ["group-1"],
        portfolioUids: ["p-2", "p-1", "p-2"],
      }),
    ).toEqual({ groupUids: ["group-1"], portfolioUids: ["p-1", "p-2"] });
  });
});
