import styles from "./quick-analytics.module.css";
import { QuickTimeSeriesChart } from "./quick-time-series-chart";
import type { ReactNode } from "react";
import {
  QuickCoverageFooter,
  QuickMetricSelector,
  QuickState,
  QuickStatStrip,
  QuickSurfaceHeader,
  QuickWindowSelector,
} from "./quick-shared";
import {
  DEFAULT_QUICK_WINDOWS,
  resolveQuickWindow,
  type QuickCoverage,
  type QuickDataStatus,
  type QuickMetric,
  type QuickSeries,
  type QuickStatistic,
  type QuickSubject,
  type QuickWindow,
} from "./types";

export function QuickSpread({
  subject,
  comparisons,
  metrics,
  metricId,
  onMetricChange,
  spreadMetric,
  windows = DEFAULT_QUICK_WINDOWS,
  windowId,
  onWindowChange,
  showWindowSelector = true,
  underlyingSeries = [],
  spreadSeries = [],
  underlyingVisualization,
  spreadVisualization,
  underlyingLabel,
  spreadLabel,
  statistics,
  formulaLabel,
  coverage,
  status = "ready",
  errorMessage,
  emptyMessage,
  onOpenFullView,
}: {
  subject: QuickSubject;
  comparisons: readonly QuickSubject[];
  metrics: readonly QuickMetric[];
  metricId: string;
  onMetricChange?: (metricId: string) => void;
  spreadMetric: QuickMetric;
  windows?: readonly QuickWindow[];
  windowId?: string;
  onWindowChange?: (windowId: string) => void;
  showWindowSelector?: boolean;
  underlyingSeries?: readonly QuickSeries[];
  spreadSeries?: readonly QuickSeries[];
  underlyingVisualization?: ReactNode;
  spreadVisualization?: ReactNode;
  underlyingLabel?: string;
  spreadLabel?: string;
  statistics: readonly QuickStatistic[];
  formulaLabel: string;
  coverage?: QuickCoverage;
  status?: QuickDataStatus;
  errorMessage?: string;
  emptyMessage?: string;
  onOpenFullView?: () => void;
}) {
  if (!comparisons.length) throw new Error("Quick Spread requires at least one comparison subject.");
  const metric = metrics.find((item) => item.id === metricId);
  if (!metric) throw new Error(`Unknown Quick Spread metric: ${metricId}`);
  const activeWindow = resolveQuickWindow(windows, windowId);
  const title = `${subject.label} vs ${comparisons.map((item) => item.label).join(" / ")}`;
  return (
    <section className={styles.surface} aria-label={`Quick Spread for ${subject.label}`}>
      <QuickSurfaceHeader eyebrow="Quick Spread" subject={subject} title={title} onOpenFullView={onOpenFullView} />
      {(metrics.length > 1 || showWindowSelector) && (
        <div className={styles.toolbar}>
          <QuickMetricSelector metrics={metrics} value={metric.id} onChange={onMetricChange} />
          {showWindowSelector && (
            <QuickWindowSelector windows={windows} value={activeWindow.id} onChange={onWindowChange} />
          )}
        </div>
      )}
      <span className={styles.formula}>{formulaLabel}</span>
      <QuickState status={status} errorMessage={errorMessage} emptyMessage={emptyMessage} />
      {status === "ready" && (
        <>
          <QuickStatStrip statistics={statistics} metric={spreadMetric} />
          <div className={styles.chartStack}>
            <div className={styles.chartSection}>
              <span className={styles.chartLabel}>{underlyingLabel ?? metric.label}</span>
              {underlyingVisualization ?? (
                <QuickTimeSeriesChart
                  series={underlyingSeries}
                  metric={metric}
                  window={activeWindow}
                  height={260}
                  ariaLabel={`${metric.label} comparison for ${title}`}
                />
              )}
            </div>
            <div className={styles.chartSection}>
              <span className={styles.chartLabel}>{spreadLabel ?? spreadMetric.label}</span>
              {spreadVisualization ?? (
                <QuickTimeSeriesChart
                  series={spreadSeries}
                  metric={spreadMetric}
                  window={activeWindow}
                  height={250}
                  ariaLabel={`${spreadMetric.label} history for ${title}`}
                />
              )}
            </div>
          </div>
          <QuickCoverageFooter coverage={coverage} />
        </>
      )}
    </section>
  );
}
