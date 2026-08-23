import { z } from "zod";

const PortfolioHolderGroupPayloadSchema = z.object({
  group_uid: z.string().uuid(),
  display_name: z.string(),
});

const PortfolioHolderPayloadSchema = z.object({
  asset_uid: z.string().uuid(),
  asset_identifier: z.string(),
  portfolio_uid: z.string().uuid(),
  portfolio_identifier: z.string(),
  weight: z.number(),
  side: z.enum(["long", "short"]),
  weights_at: z.string(),
  groups: z.array(PortfolioHolderGroupPayloadSchema),
});

export const PortfolioHoldersPayloadSchema = z.object({
  status: z.literal("ready"),
  requested_asset_count: z.number().int().nonnegative(),
  matched_asset_count: z.number().int().nonnegative(),
  portfolio_count: z.number().int().nonnegative(),
  holdings: z.array(PortfolioHolderPayloadSchema),
});

export type PortfolioHolderGroup = {
  groupUid: string;
  displayName: string;
};

export type PortfolioHolding = {
  assetUid: string;
  assetIdentifier: string;
  portfolioUid: string;
  portfolioIdentifier: string;
  weight: number;
  side: "long" | "short";
  weightsAt: string;
  groups: PortfolioHolderGroup[];
};

export type PortfolioHoldersResponse = {
  status: "ready";
  requestedAssetCount: number;
  matchedAssetCount: number;
  portfolioCount: number;
  holdings: PortfolioHolding[];
};

export function parsePortfolioHolders(payload: unknown): PortfolioHoldersResponse {
  const parsed = PortfolioHoldersPayloadSchema.parse(payload);
  return {
    status: parsed.status,
    requestedAssetCount: parsed.requested_asset_count,
    matchedAssetCount: parsed.matched_asset_count,
    portfolioCount: parsed.portfolio_count,
    holdings: parsed.holdings.map((holding) => ({
      assetUid: holding.asset_uid,
      assetIdentifier: holding.asset_identifier,
      portfolioUid: holding.portfolio_uid,
      portfolioIdentifier: holding.portfolio_identifier,
      weight: holding.weight,
      side: holding.side,
      weightsAt: holding.weights_at,
      groups: holding.groups.map((group) => ({
        groupUid: group.group_uid,
        displayName: group.display_name,
      })),
    })),
  };
}

export function portfolioHoldersByAssetUid(
  response?: PortfolioHoldersResponse,
): Map<string, PortfolioHolding[]> {
  const grouped = new Map<string, PortfolioHolding[]>();
  for (const holding of response?.holdings ?? []) {
    grouped.set(holding.assetUid, [...(grouped.get(holding.assetUid) ?? []), holding]);
  }
  return grouped;
}

export function portfolioHolderFingerprint(assetUids: string[]): string {
  return [...new Set(assetUids.filter(Boolean))].sort().join("|");
}
