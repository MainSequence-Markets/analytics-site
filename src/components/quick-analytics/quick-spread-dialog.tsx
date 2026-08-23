import { useState } from "react";

import { useAsyncResource } from "@/lib/async-resource";

import { QuickAnalyticsDialog } from "./quick-analytics-dialog";
import { QuickSpread } from "./quick-spread";
import {
  DEFAULT_QUICK_WINDOWS,
  resolveQuickWindow,
  type QuickDataStatus,
  type QuickMetric,
  type QuickSpreadDataSource,
  type QuickSubject,
  type QuickWindow,
} from "./types";

export function QuickSpreadDialog({
  subject,
  comparisons,
  metrics,
  spreadMetric,
  dataSource,
  dataSourceId,
  windows = DEFAULT_QUICK_WINDOWS,
  initialMetricId,
  initialWindowId,
  asOf,
  formulaLabel,
  underlyingLabel,
  spreadLabel,
  emptyMessage,
  onClose,
}: {
  subject: QuickSubject;
  comparisons: readonly QuickSubject[];
  metrics: readonly QuickMetric[];
  spreadMetric: QuickMetric;
  dataSource: QuickSpreadDataSource;
  dataSourceId: string;
  windows?: readonly QuickWindow[];
  initialMetricId?: string;
  initialWindowId?: string;
  asOf?: string;
  formulaLabel?: string;
  underlyingLabel?: string;
  spreadLabel?: string;
  emptyMessage?: string;
  onClose: () => void;
}) {
  if (!metrics.length) throw new Error("Quick Spread Dialog requires at least one metric.");
  const defaultMetricId = initialMetricId ?? metrics[0].id;
  if (!metrics.some((metric) => metric.id === defaultMetricId)) {
    throw new Error(`Unknown initial Quick Spread metric: ${defaultMetricId}`);
  }
  const defaultWindow = resolveQuickWindow(windows, initialWindowId);
  const [metricId, setMetricId] = useState(defaultMetricId);
  const [windowId, setWindowId] = useState(defaultWindow.id);
  const activeWindow = resolveQuickWindow(windows, windowId);
  const comparisonIds = comparisons.map((comparison) => comparison.id);
  const result = useAsyncResource({
    key: [
      "quick-spread",
      dataSourceId,
      subject.id,
      comparisonIds,
      metricId,
      activeWindow.days,
      asOf ?? "latest",
    ],
    loader: (signal) => dataSource.load({
      subjectId: subject.id,
      comparisonIds,
      metricId,
      windowDays: activeWindow.days,
      asOf,
    }, signal),
    staleTime: 60_000,
  });
  const hasSpreadObservations = result.data?.spreadSeries.some(
    (series) => series.points.length > 0,
  ) ?? false;
  const status: QuickDataStatus = result.isLoading
    ? "loading"
    : result.error
      ? "error"
      : result.data
        ? hasSpreadObservations ? "ready" : "empty"
        : "idle";
  const metric = metrics.find((item) => item.id === metricId) ?? metrics[0];

  return (
    <QuickAnalyticsDialog
      open
      ariaLabel={`Quick Spread for ${subject.label}`}
      size="wide"
      onClose={onClose}
    >
      <QuickSpread
        subject={subject}
        comparisons={comparisons}
        metrics={metrics}
        metricId={metricId}
        onMetricChange={setMetricId}
        spreadMetric={spreadMetric}
        windows={windows}
        windowId={windowId}
        onWindowChange={setWindowId}
        underlyingSeries={result.data?.underlyingSeries ?? []}
        spreadSeries={result.data?.spreadSeries ?? []}
        underlyingLabel={underlyingLabel}
        spreadLabel={spreadLabel}
        statistics={result.data?.statistics ?? []}
        formulaLabel={result.data?.formulaLabel ?? formulaLabel ?? `${metric.label} difference on common observation dates.`}
        coverage={result.data?.coverage}
        status={status}
        errorMessage={result.error?.message}
        emptyMessage={emptyMessage}
      />
    </QuickAnalyticsDialog>
  );
}
