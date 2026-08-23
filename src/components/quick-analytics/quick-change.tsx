import styles from "./quick-analytics.module.css";
import { QuickMetricSelector, QuickState, QuickSurfaceHeader } from "./quick-shared";
import {
  formatQuickValue,
  quickChangeTone,
  type QuickChangeColumn,
  type QuickChangeRow,
  type QuickDataStatus,
  type QuickMetric,
  type QuickSubject,
} from "./types";

export function QuickChange({
  subject,
  columns,
  rows,
  maximumHorizonDays = 90,
  status = "ready",
  errorMessage,
  metrics,
  metricId,
  onMetricChange,
  onOpenFullView,
}: {
  subject: QuickSubject;
  columns: readonly QuickChangeColumn[];
  rows: readonly QuickChangeRow[];
  maximumHorizonDays?: number;
  status?: QuickDataStatus;
  errorMessage?: string;
  metrics?: readonly QuickMetric[];
  metricId?: string;
  onMetricChange?: (metricId: string) => void;
  onOpenFullView?: () => void;
}) {
  if (!Number.isInteger(maximumHorizonDays) || maximumHorizonDays <= 0) {
    throw new Error("Quick Change requires a finite positive maximum horizon.");
  }
  const visibleRows = rows.filter((row) => {
    if (!Number.isInteger(row.days) || row.days <= 0) {
      throw new Error(`Quick Change row ${row.id} must use a finite positive horizon.`);
    }
    return row.days <= maximumHorizonDays;
  });
  return (
    <section className={styles.surface} aria-label={`Quick Change for ${subject.label}`}>
      <QuickSurfaceHeader eyebrow="Quick Change" subject={subject} onOpenFullView={onOpenFullView} />
      {metrics && metricId && (
        <div className={styles.toolbar}>
          <QuickMetricSelector metrics={metrics} value={metricId} onChange={onMetricChange} />
        </div>
      )}
      <QuickState status={status} errorMessage={errorMessage} />
      {status === "ready" && visibleRows.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.changeTable}>
            <thead>
              <tr>
                <th>Window</th>
                <th>Comparison date</th>
                {columns.map((column) => <th className={styles.numeric} key={column.id}>{column.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <td>{row.label}</td>
                  <td className={styles.comparisonDate}>{displayDate(row.comparisonTime)}</td>
                  {columns.map((column) => {
                    const value = row.values[column.id] ?? null;
                    return (
                      <td className={styles.numeric} data-tone={quickChangeTone(value, column.metric)} key={column.id}>
                        {formatQuickValue(value, column.metric, true)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {status === "ready" && !visibleRows.length && <div className={styles.state}>No bounded change horizons are available.</div>}
    </section>
  );
}

function displayDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return "Unavailable";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
}
