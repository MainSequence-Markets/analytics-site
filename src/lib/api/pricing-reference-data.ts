import type { TabularFrame } from "@/lib/api/types";
import { useAsyncResource } from "@/lib/async-resource";
import { pricingApiPost } from "@/lib/runtime/markets-runtime";

export function usePricingMarketDataSets(enabled = true) {
  return useAsyncResource({
    key: ["pricing-market-data-sets"],
    loader: (signal) =>
      pricingApiPost<TabularFrame>(
        "/workspace/portfolio-analytics/market-data-sets",
        { include_inactive: false },
        signal,
      ),
    enabled,
    staleTime: 10 * 60_000,
  });
}

export function usePricingCurveSearch(query: string, enabled = true) {
  const normalizedQuery = query.trim();
  return useAsyncResource({
    key: ["pricing-curves", normalizedQuery],
    loader: (signal) =>
      pricingApiPost<TabularFrame>(
        "/workspace/portfolio-analytics/curves/search",
        { query: normalizedQuery, limit: 25 },
        signal,
      ),
    enabled: enabled && normalizedQuery.length > 0,
    staleTime: 5 * 60_000,
  });
}

export function usePricingCurveInventory(enabled = true) {
  return useAsyncResource({
    key: ["pricing-curves-inventory"],
    loader: (signal) =>
      pricingApiPost<TabularFrame>(
        "/workspace/portfolio-analytics/curves/search",
        { query: "", limit: 100 },
        signal,
      ),
    enabled,
    staleTime: 10 * 60_000,
  });
}
