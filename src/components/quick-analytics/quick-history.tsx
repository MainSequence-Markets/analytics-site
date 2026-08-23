import styles from "./quick-analytics.module.css";
import { QuickTimeSeriesChart } from "./quick-time-series-chart";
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

export function QuickHistory({
  subject,
  metrics,
  metricId,
  onMetricChange,
  windows = DEFAULT_QUICK_WINDOWS,
  windowId,
  onWindowChange,
  series,
  statistics,
  coverage,
  status = "ready",
  errorMessage,
  onOpenFullView,
  height = 300,
}: {
  subject: QuickSubject;
  metrics: readonly QuickMetric[];
  metricId: string;
  onMetricChange?: (metricId: string) => void;
  windows?: readonly QuickWindow[];
  windowId?: string;
  onWindowChange?: (windowId: string) => void;
  series: readonly QuickSeries[];
  statistics: readonly QuickStatistic[];
  coverage?: QuickCoverage;
  status?: QuickDataStatus;
  errorMessage?: string;
  onOpenFullView?: () => void;
  height?: number;
}) {
  const metric = metrics.find((item) => item.id === metricId);
  if (!metric) throw new Error(`Unknown Quick History metric: ${metricId}`);
  const activeWindow = resolveQuickWindow(windows, windowId);
  return (
    <section className={styles.surface} aria-label={`Quick History for ${subject.label}`}>
      <QuickSurfaceHeader eyebrow="Quick History" subject={subject} onOpenFullView={onOpenFullView} />
      <div className={styles.toolbar}>
        <QuickMetricSelector metrics={metrics} value={metric.id} onChange={onMetricChange} />
        <QuickWindowSelector windows={windows} value={activeWindow.id} onChange={onWindowChange} />
      </div>
      <QuickState status={status} errorMessage={errorMessage} />
      {status === "ready" && (
        <>
          <QuickStatStrip statistics={statistics} metric={metric} />
          <QuickTimeSeriesChart
            series={series}
            metric={metric}
            window={activeWindow}
            height={height}
            ariaLabel={`${metric.label} history for ${subject.label}`}
          />
          <QuickCoverageFooter coverage={coverage} />
        </>
      )}
    </section>
  );
}
