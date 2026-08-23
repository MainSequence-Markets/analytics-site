import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  prefetchResource,
  getAsyncResourceDebugSnapshot,
  resetAsyncResourceCache,
  serializeResourceKey,
  useAsyncMutation,
} from "./async-resource";

describe("async resource cache", () => {
  beforeEach(() => resetAsyncResourceCache());

  it("deduplicates concurrent requests for the same stable key", async () => {
    const loader = vi.fn(async () => ({ rows: [1] }));
    const key = ["snapshot", { group_uids: ["group-1"], sections: ["overview"] }];

    const [first, second] = await Promise.all([
      prefetchResource(key, loader),
      prefetchResource(key, loader),
    ]);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
  });

  it("normalizes object property order in cache keys", () => {
    expect(serializeResourceKey(["frame", { a: 1, b: 2 }])).toBe(
      serializeResourceKey(["frame", { b: 2, a: 1 }]),
    );
  });

  it("publishes the keys of resources that are still calculating", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const key = ["portfolio-analytics-snapshot", "overview", { group_uids: ["group-1"] }];

    const request = prefetchResource(key, async () => {
      await gate;
      return "ready";
    });

    expect(getAsyncResourceDebugSnapshot().inFlightKeys).toEqual([
      serializeResourceKey(key),
    ]);
    release();
    await request;
    expect(getAsyncResourceDebugSnapshot().inFlightKeys).toEqual([]);
  });

  it("publishes mutation activity across readiness waits and request execution", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const activityKey = ["single-security-valuation"] as const;
    const { result } = renderHook(() =>
      useAsyncMutation({
        activityKey,
        mutationFn: async () => {
          await gate;
          return "ready";
        },
      }),
    );
    let request: Promise<string> | undefined;

    act(() => {
      request = result.current.mutateAsync(undefined);
    });

    expect(getAsyncResourceDebugSnapshot().inFlightKeys).toContain(
      serializeResourceKey(activityKey),
    );
    release();
    await act(async () => {
      await request;
    });
    expect(getAsyncResourceDebugSnapshot().inFlightKeys).not.toContain(
      serializeResourceKey(activityKey),
    );
  });

  it("bounds settled cache entries", async () => {
    for (let index = 0; index < 100; index += 1) {
      await prefetchResource(["bounded", index], async () => index);
    }

    expect(getAsyncResourceDebugSnapshot().cacheEntries).toBeLessThanOrEqual(80);
  });
});
