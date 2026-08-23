import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadPortfolioHolders } from "./api";

const coreApiPost = vi.hoisted(() => vi.fn());

vi.mock("@/lib/runtime/markets-runtime", () => ({
  coreApiPost,
}));

describe("portfolio holders API", () => {
  beforeEach(() => coreApiPost.mockReset());

  it("sends one deduplicated canonical-asset request and maps the response", async () => {
    coreApiPost.mockResolvedValue({
      status: "ready",
      requested_asset_count: 2,
      matched_asset_count: 1,
      portfolio_count: 1,
      holdings: [{
        asset_uid: "11111111-1111-4111-8111-111111111111",
        asset_identifier: "91_ALSEA_26-3",
        portfolio_uid: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        portfolio_identifier: "Portfolio A",
        weight: 0.125,
        side: "long",
        weights_at: "2026-07-17T00:00:00Z",
        groups: [{
          group_uid: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          display_name: "Government Funds",
        }],
      }],
    });
    const signal = new AbortController().signal;

    const result = await loadPortfolioHolders([
      "11111111-1111-4111-8111-111111111111",
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    ], signal);

    expect(coreApiPost).toHaveBeenCalledOnce();
    expect(coreApiPost).toHaveBeenCalledWith(
      "/workspace/portfolio-analytics/holdings/by-assets",
      {
        asset_uids: [
          "11111111-1111-4111-8111-111111111111",
          "22222222-2222-4222-8222-222222222222",
        ],
      },
      signal,
    );
    expect(result).toMatchObject({
      requestedAssetCount: 2,
      matchedAssetCount: 1,
      portfolioCount: 1,
      holdings: [{
        assetUid: "11111111-1111-4111-8111-111111111111",
        portfolioIdentifier: "Portfolio A",
        groups: [{ displayName: "Government Funds" }],
      }],
    });
  });
});
