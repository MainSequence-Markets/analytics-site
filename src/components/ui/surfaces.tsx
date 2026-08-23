import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <div className="subtitle">{description}</div>
      </div>
      {actions}
    </header>
  );
}

export function Panel({
  title,
  note,
  actions,
  children,
}: {
  title?: string;
  note?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel command-center-theme-surface">
      {(title || note || actions) && (
        <div className="panel-header">
          <div>
            {title && <div className="panel-title">{title}</div>}
            {note && <div className="panel-note">{note}</div>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function KpiGrid({ values }: { values: Record<string, number | string | null | undefined> }) {
  return (
    <div className="kpi-grid">
      {Object.entries(values).map(([label, value]) => (
        <div className="kpi command-center-theme-surface" key={label}>
          <div className="kpi-label">{label.replaceAll("_", " ")}</div>
          <div className="kpi-value">{value == null ? "—" : formatMetric(value)}</div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function QueryMessage({
  error,
  loading,
  message,
}: {
  error?: Error | null;
  loading?: boolean;
  message?: string;
}) {
  if (error) return <div className="error-box">{error.message}</div>;
  if (loading) return <div className="empty">{message || "Loading current data…"}</div>;
  return null;
}

function formatMetric(value: number | string): string {
  return typeof value === "number" ? new Intl.NumberFormat().format(value) : value;
}
