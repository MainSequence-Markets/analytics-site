import { ChevronRight } from "lucide-react";
import { type ReactNode, useState } from "react";

export function CollapsiblePanel({
  title,
  note,
  badge,
  actions,
  children,
  defaultOpen = false,
}: {
  title: string;
  note?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="panel command-center-theme-surface collapsible-panel" data-open={open}>
      <div className="collapsible-panel-header">
        <button
          className="collapsible-panel-trigger"
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          <ChevronRight className="collapsible-panel-chevron" size={15} />
          <span>
            <strong className="panel-title">{title}</strong>
            {note && <small className="panel-note">{note}</small>}
          </span>
          {badge && <span className="collapsible-panel-badge">{badge}</span>}
        </button>
        {actions}
      </div>
      {open && <div className="collapsible-panel-content">{children}</div>}
    </section>
  );
}
