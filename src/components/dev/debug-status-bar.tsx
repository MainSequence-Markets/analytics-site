import { Bug, ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";

import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";
import { universeLabel } from "@/lib/universe/model";
import { useWorkspaceActivity } from "@/lib/activity/workspace-activity";
import { useAsyncResourceDebug } from "@/lib/async-resource";
import {
  clearRequestLog,
  type RequestLogEntry,
  useRequestLog,
} from "@/lib/debug/request-log";
import { useMarketsRuntimeStatus } from "@/lib/runtime/markets-runtime";

export function DebugStatusBar() {
  const { entries } = useRequestLog();
  const { pathname } = useLocation();
  const runtime = useMarketsRuntimeStatus();
  const workflowEntries = useWorkspaceActivity();
  const resources = useAsyncResourceDebug();
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const selectedGroup = activeUniverse ? universeLabel(activeUniverse) : null;
  const [expanded, setExpanded] = useState(false);
  const pending = useMemo(
    () => entries.filter((entry) => entry.status === "pending"),
    [entries],
  );
  const errorCount = useMemo(
    () => entries.filter((entry) => entry.status === "error").length,
    [entries],
  );
  const active = pending[0];
  const latest = entries[0];
  const activeWorkflows = workflowEntries.filter(
    (workflow) => workflow.status === "queued" || workflow.status === "loading",
  );

  return (
    <section className="debug-status-root" data-expanded={expanded} aria-label="Debug request activity">
      {expanded && (
        <div className="debug-status-drawer" id="debug-request-log">
          <div className="debug-drawer-header">
            <div>
              <strong>Workflow cache</strong>
              <span>Selection-owned fixed localStorage slots</span>
            </div>
            <span>{workflowEntries.length} active slots</span>
          </div>
          <div className="debug-log" aria-label="Workspace workflow cache">
            {workflowEntries.map((workflow) => (
              <div className="debug-log-row" key={`${workflow.owner}:${workflow.id}`}>
                <div className="debug-log-detail">
                  <dl>
                    <div><dt>Workflow</dt><dd><code>{workflow.id}</code></dd></div>
                    <div><dt>Owner</dt><dd><code>{workflow.owner}</code></dd></div>
                    <div><dt>Status</dt><dd>{workflow.status}</dd></div>
                    <div><dt>Source</dt><dd>{workflow.source}</dd></div>
                    <div><dt>Completed</dt><dd>{workflow.completedStages?.join(", ") || "—"}</dd></div>
                    <div><dt>Pending</dt><dd>{workflow.pendingStages?.join(", ") || "—"}</dd></div>
                  </dl>
                </div>
              </div>
            ))}
          </div>
          <div className="debug-drawer-header">
            <div>
              <strong>Request activity</strong>
              <span>Frontend calls to the project API proxy</span>
            </div>
            <span>{entries.length} retained / 150 max</span>
          </div>
          <div className="debug-log" role="log" aria-label="API request log">
            {entries.length === 0 ? (
              <div className="debug-log-empty">No API requests recorded in this browser session.</div>
            ) : (
              entries.map((entry) => <RequestLogRow entry={entry} key={entry.id} />)
            )}
          </div>
        </div>
      )}
      <div className="debug-status-summary">
        <button
          className="debug-status-toggle"
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls="debug-request-log"
        >
          <Bug size={12} />
          <strong>Debug</strong>
          {expanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
        <div className="debug-status-latest" aria-live="polite">
          <span className={`debug-state-dot ${pending.length ? "is-pending" : ""}`} />
          {active ? (
            <>
              <strong>{pending.length} pending</strong>
              <code title={`${active.method} ${active.path}`}>{active.label}</code>
            </>
          ) : latest ? (
            <>
              <strong>{statusLabel(latest)}</strong>
              <code title={`${latest.method} ${latest.path}`}>{latest.label}</code>
              {latest.durationMs != null && <span>{latest.durationMs} ms</span>}
            </>
          ) : (
            <span>Idle · no requests yet</span>
          )}
        </div>
        <div className="debug-runtime-summary" title={runtime.message}>
          <span data-status={runtime.coreStatus}>core {runtime.coreStatus}</span>
          <span data-status={runtime.pricingStatus}>pricing {runtime.pricingStatus}</span>
          <span title={resources.lastEvent}>cache {resources.cacheEntries}</span>
          <span>workflow {workflowEntries.length}</span>
          <span>active {activeWorkflows.length}</span>
          <span>inflight {resources.inFlight}</span>
          <code title={pathname}>{pathname}</code>
          {selectedGroup && <code title={selectedGroup}>{selectedGroup}</code>}
        </div>
        <div className="debug-status-actions">
          <span>{entries.length} req</span>
          {errorCount > 0 && <span className="debug-error-count">{errorCount} failed</span>}
          <button
            type="button"
            onClick={clearRequestLog}
            disabled={entries.length === 0}
            aria-label="Clear request log"
            title="Clear request log"
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>
    </section>
  );
}

function RequestLogRow({ entry }: { entry: RequestLogEntry }) {
  return (
    <details className="debug-log-row">
      <summary>
        <time dateTime={new Date(entry.startedAt).toISOString()}>{formatTime(entry.startedAt)}</time>
        <span className={`debug-method is-${entry.method.toLowerCase()}`}>{entry.method}</span>
        <code title={`${entry.method} ${entry.path}`}>{entry.label}</code>
        <span className={`debug-request-state is-${entry.status}`}>{statusLabel(entry)}</span>
        <span className="debug-duration">
          {entry.durationMs == null ? "—" : `${entry.durationMs} ms`}
        </span>
      </summary>
      <div className="debug-log-detail">
        <dl>
          <div><dt>Started</dt><dd>{new Date(entry.startedAt).toLocaleString()}</dd></div>
          <div><dt>Request</dt><dd><code>{entry.method} {entry.path}</code></dd></div>
        </dl>
        {entry.requestBody && (
          <div>
            <span className="debug-detail-label">Request body</span>
            <pre>{entry.requestBody}</pre>
          </div>
        )}
        {entry.error && <div className="debug-log-error">{entry.error}</div>}
      </div>
    </details>
  );
}

function statusLabel(entry: RequestLogEntry): string {
  if (entry.status === "pending") return "pending";
  if (entry.status === "retrying") return entry.httpStatus ? `${entry.httpStatus} retrying` : "retrying";
  if (entry.status === "cancelled") return "cancelled";
  if (entry.status === "error") return entry.httpStatus ? `${entry.httpStatus} failed` : "network failed";
  return entry.httpStatus ? `${entry.httpStatus} ok` : "ok";
}

function formatTime(value: number): string {
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}
