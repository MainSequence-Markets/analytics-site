import { ExternalLink } from "lucide-react";

import styles from "./quick-analytics.module.css";
import {
  formatQuickValue,
  requireBoundedQuickWindows,
  type QuickCoverage,
  type QuickDataStatus,
  type QuickMetric,
  type QuickStatistic,
  type QuickSubject,
  type QuickWindow,
} from "./types";

export function QuickSurfaceHeader({
  eyebrow,
  subject,
  title,
  onOpenFullView,
}: {
  eyebrow: string;
  subject: QuickSubject;
  title?: string;
  onOpenFullView?: () => void;
}) {
  return (
    <header className={styles.surfaceHeader}>
      <div className={styles.surfaceIdentity}>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <h2 className={styles.title}>{title ?? subject.label}</h2>
        {subject.description && <p className={styles.description}>{subject.description}</p>}
      </div>
      {onOpenFullView && (
        <button className={styles.headerAction} onClick={onOpenFullView} type="button">
          <ExternalLink size={12} /> Open full view
        </button>
      )}
    </header>
  );
}

export function QuickMetricSelector({
  metrics,
  value,
  onChange,
}: {
  metrics: readonly QuickMetric[];
  value: string;
  onChange?: (value: string) => void;
}) {
  if (metrics.length <= 1) return null;
  return (
    <div className={styles.controlGroup}>
      <span className={styles.controlLabel}>Metric</span>
      <div className={styles.segments} role="group" aria-label="Quick analytics metric">
        {metrics.map((metric) => (
          <button
            aria-pressed={metric.id === value}
            className={styles.segment}
            data-active={metric.id === value}
            onClick={() => onChange?.(metric.id)}
            type="button"
            key={metric.id}
          >
            {metric.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function QuickWindowSelector({
  windows,
  value,
  onChange,
}: {
  windows: readonly QuickWindow[];
  value: string;
  onChange?: (value: string) => void;
}) {
  requireBoundedQuickWindows(windows);
  return (
    <div className={styles.controlGroup}>
      <span className={styles.controlLabel}>Window</span>
      <div className={styles.segments} role="group" aria-label="Quick analytics window">
        {windows.map((window) => (
          <button
            aria-pressed={window.id === value}
            className={styles.segment}
            data-active={window.id === value}
            onClick={() => onChange?.(window.id)}
            title={`${window.days} calendar days`}
            type="button"
            key={window.id}
          >
            {window.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function QuickState({
  status,
  errorMessage,
  emptyMessage,
}: {
  status: QuickDataStatus;
  errorMessage?: string;
  emptyMessage?: string;
}) {
  if (status === "ready") return null;
  const message = status === "loading"
    ? "Loading bounded history…"
    : status === "error"
      ? errorMessage || "The analytical data could not be loaded."
      : status === "empty"
        ? emptyMessage || "No aligned observations are available in this bounded window."
      : "Select an instrument to load analytics.";
  return <div className={styles.state} data-tone={status === "error" ? "error" : "neutral"}>{message}</div>;
}

export function QuickStatStrip({
  statistics,
  metric,
}: {
  statistics: readonly QuickStatistic[];
  metric: QuickMetric;
}) {
  if (!statistics.length) return null;
  return (
    <dl className={styles.statStrip}>
      {statistics.map((statistic) => (
        <div className={styles.stat} data-tone={statistic.tone ?? "neutral"} key={statistic.id}>
          <dt>{statistic.label}</dt>
          <dd>{statistic.displayValue ?? formatQuickValue(statistic.value, metric)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function QuickCoverageFooter({ coverage }: { coverage?: QuickCoverage }) {
  if (!coverage) return null;
  return (
    <footer className={styles.coverage}>
      <span>{formatInteger(coverage.observationCount)} observations</span>
      {coverage.coveragePercent != null && <span>{formatPercent(coverage.coveragePercent)} coverage</span>}
      {coverage.missingObservations != null && <span>{formatInteger(coverage.missingObservations)} missing observations</span>}
      {coverage.sourceLabel && <span>{coverage.sourceLabel}</span>}
    </footer>
  );
}

function formatInteger(value: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(value);
}

function formatPercent(value: number): string {
  return `${new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}%`;
}
