import { useState } from "react";

import {
  QuickAnalyticsDialog,
  QuickChange,
  QuickHistory,
} from "@/components/quick-analytics";
import {
  ASSET_HISTORY_METRICS,
  ASSET_HISTORY_WINDOWS,
  assetChangeColumns,
  assetChangeRows,
  assetHistoryCoverage,
  assetHistorySeries,
  assetHistoryStatistics,
  assetHistorySubject,
  loadAssetHistory,
  type BoundedAssetHistoryPeriod,
} from "@/features/fixed-income-analytics/asset-quick-analytics";
import { useAsyncResource } from "@/lib/async-resource";

import type {
  AssetQuickAnalyticsProps,
} from "@/components/data-grid/asset-action-provider";

export function AssetQuickAnalyticsDialog({
  assetIdentifier,
  view,
  onClose,
}: AssetQuickAnalyticsProps) {
  const [period, setPeriod] = useState<BoundedAssetHistoryPeriod>("3m");
  const requestPeriod: BoundedAssetHistoryPeriod = view === "change" ? "1y" : period;

  const history = useAsyncResource({
    key: ["fixed-income-analytics", "asset-quick-history", assetIdentifier, "yield", requestPeriod],
    loader: (signal) => loadAssetHistory({ assetIdentifier, period: requestPeriod }, signal),
    staleTime: 60_000,
  });
  const subject = assetHistorySubject(assetIdentifier, history.data);
  const status = history.isLoading
    ? "loading"
    : history.error
      ? "error"
      : history.data
        ? "ready"
        : "idle";

  return (
    <QuickAnalyticsDialog
      open
      ariaLabel={`${view === "history" ? "Historical" : "Change"} for ${assetIdentifier}`}
      size={view === "history" ? "wide" : "default"}
      onClose={onClose}
    >
      {view === "history" ? (
        <QuickHistory
          subject={subject}
          metrics={ASSET_HISTORY_METRICS}
          metricId="yield"
          windows={ASSET_HISTORY_WINDOWS}
          windowId={period}
          onWindowChange={(value) => setPeriod(value as BoundedAssetHistoryPeriod)}
          series={assetHistorySeries(history.data)}
          statistics={assetHistoryStatistics(history.data)}
          coverage={assetHistoryCoverage(history.data)}
          status={status}
          errorMessage={history.error?.message}
          height={330}
        />
      ) : (
        <QuickChange
          subject={subject}
          columns={assetChangeColumns()}
          rows={assetChangeRows(history.data)}
          maximumHorizonDays={90}
          status={status}
          errorMessage={history.error?.message}
        />
      )}
    </QuickAnalyticsDialog>
  );
}
