import { apiGet } from "@/lib/api/client";
import type { TabularFrame } from "@/lib/api/types";
import { useAsyncResource } from "@/lib/async-resource";

export function usePortfolioGroupSearch(query: string) {
  const normalizedQuery = query.trim();
  return useAsyncResource({
    key: ["portfolio-groups", normalizedQuery],
    loader: (signal) =>
      apiGet<TabularFrame>(
        "/workspace/portfolio-analytics/groups/search",
        { query: normalizedQuery, limit: 50 },
        signal,
      ),
    enabled: normalizedQuery.length >= 2,
    staleTime: 5 * 60_000,
  });
}
