import { coreApiPost } from "@/lib/runtime/markets-runtime";

import {
  parsePortfolioHolders,
  type PortfolioHoldersResponse,
} from "./model";

export async function loadPortfolioHolders(
  assetUids: string[],
  signal: AbortSignal,
): Promise<PortfolioHoldersResponse> {
  const payload = await coreApiPost<unknown>(
    "/workspace/portfolio-analytics/holdings/by-assets",
    { asset_uids: [...new Set(assetUids.filter(Boolean))] },
    signal,
  );
  return parsePortfolioHolders(payload);
}
