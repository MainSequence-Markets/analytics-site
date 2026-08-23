import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Check, Search, X } from "lucide-react";

import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";
import { usePortfolioGroupSearch } from "./api";
import { ActiveUniverseControl } from "./active-universe-control";
import {
  createRevision,
  universeLabel,
  type PortfolioUniverseSelection,
  type WorkspaceScopeMode,
  type WorkspaceUniverseCommit,
} from "@/lib/universe/model";

export type UniverseWorkspacePolicy = {
  workspaceId: string;
  label: string;
  modes: WorkspaceScopeMode[];
  defaultMode: WorkspaceScopeMode;
  universeRequired: boolean;
  showActiveUniverseControl?: boolean;
  scopeLabel?: string;
  customModeLabel?: string;
  customApplyLabel?: string;
  emptyCustomLabel?: string;
};

type WorkspaceUniverseContextValue = {
  policy: UniverseWorkspacePolicy;
  mode: WorkspaceScopeMode;
  commit: WorkspaceUniverseCommit | null;
  stale: boolean;
  setMode: (mode: WorkspaceScopeMode) => void;
  applyActiveUniverse: () => void;
  commitCustomUniverse: (universe: PortfolioUniverseSelection) => void;
};

const WorkspaceUniverseContext = createContext<WorkspaceUniverseContextValue | null>(null);

export function UniverseWorkspaceShell({
  policy,
  children,
}: {
  policy: UniverseWorkspacePolicy;
  children: ReactNode;
}) {
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const [workspaceState, setWorkspaceState] = useState(() => initialWorkspaceState(
    policy,
    activeUniverse,
  ));
  const { commit, mode } = workspaceState;

  const commitSelection = useCallback((
    nextMode: WorkspaceScopeMode,
    universe: PortfolioUniverseSelection | null,
    activeRevision: string | null,
  ) => {
    const next = createWorkspaceCommit(
      policy.workspaceId,
      nextMode,
      universe,
      activeRevision,
    );
    setWorkspaceState({ commit: next, mode: nextMode });
  }, [policy.workspaceId]);

  const applyActiveUniverse = useCallback(() => {
    if (!activeUniverse) return;
    commitSelection("active", activeUniverse, activeUniverse.revision);
  }, [activeUniverse, commitSelection]);

  useEffect(() => {
    if (commit) writeWorkspaceCommit(commit);
  }, [commit]);

  useEffect(() => {
    if (policy.defaultMode !== "active") return undefined;
    const syncActiveUniverse = (
      nextUniverse: ReturnType<typeof useActiveUniverseStore.getState>["activeUniverse"],
    ) => {
      if (!nextUniverse) return;
      setWorkspaceState((current) => {
        if (current.commit || current.mode !== "active") return current;
        const next = createWorkspaceCommit(
          policy.workspaceId,
          "active",
          nextUniverse,
          nextUniverse.revision,
        );
        return { commit: next, mode: "active" };
      });
    };
    const unsubscribe = useActiveUniverseStore.subscribe((state) => {
      syncActiveUniverse(state.activeUniverse);
    });
    const catchUpTimer = window.setTimeout(() => {
      syncActiveUniverse(useActiveUniverseStore.getState().activeUniverse);
    }, 0);
    return () => {
      window.clearTimeout(catchUpTimer);
      unsubscribe();
    };
  }, [policy.defaultMode, policy.workspaceId]);

  const setMode = useCallback((nextMode: WorkspaceScopeMode) => {
    if (!policy.modes.includes(nextMode)) return;
    if (nextMode === "market") commitSelection("market", null, null);
    else if (nextMode === "active" && activeUniverse) {
      commitSelection("active", activeUniverse, activeUniverse.revision);
    } else {
      setWorkspaceState((current) => ({ ...current, mode: nextMode }));
    }
  }, [activeUniverse, commitSelection, policy.modes]);

  const commitCustomUniverse = useCallback((universe: PortfolioUniverseSelection) => {
    commitSelection("custom", universe, null);
  }, [commitSelection]);

  const stale = Boolean(
    commit?.mode === "active" &&
    activeUniverse &&
    commit.activeRevision !== activeUniverse.revision,
  );
  const value = useMemo<WorkspaceUniverseContextValue>(() => ({
    policy,
    mode,
    commit,
    stale,
    setMode,
    applyActiveUniverse,
    commitCustomUniverse,
  }), [applyActiveUniverse, commit, commitCustomUniverse, mode, policy, setMode, stale]);

  return (
    <WorkspaceUniverseContext.Provider value={value}>
      {policy.showActiveUniverseControl !== false && (
        <div className="portfolio-universe-toolbar">
          <ActiveUniverseControl />
        </div>
      )}
      <WorkspaceScopeBar />
      {children}
    </WorkspaceUniverseContext.Provider>
  );
}

export function useWorkspaceUniverse(): WorkspaceUniverseContextValue {
  const context = useContext(WorkspaceUniverseContext);
  if (!context) throw new Error("UniverseWorkspaceShell is missing");
  return context;
}

export function useOptionalWorkspaceUniverse(): WorkspaceUniverseContextValue | null {
  return useContext(WorkspaceUniverseContext);
}

function WorkspaceScopeBar() {
  const {
    policy,
    mode,
    commit,
    stale,
    setMode,
    applyActiveUniverse,
    commitCustomUniverse,
  } = useWorkspaceUniverse();
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const requiresSelection = policy.universeRequired && mode !== "market" && !commit?.universe;

  return (
    <section className="workspace-scope-bar command-center-theme-surface" aria-label={`${policy.label} scope`}>
      <div className="workspace-scope-summary">
        <small>{policy.scopeLabel ?? "Analysis scope"}</small>
        <strong>
          {mode === "market"
            ? "Entire market"
            : mode === "custom"
              ? commit?.mode === "custom" && commit.universe
                ? universeLabel(commit.universe)
                : policy.emptyCustomLabel ?? "No custom selection"
              : universeLabel(commit?.universe ?? activeUniverse)}
        </strong>
      </div>
      <div className="tabs workspace-scope-tabs" role="group" aria-label="Analysis scope mode">
        {policy.modes.includes("market") && (
          <button className="tab" data-active={mode === "market"} onClick={() => setMode("market")}>Entire market</button>
        )}
        {policy.modes.includes("active") && (
          <button
            className="tab"
            data-active={mode === "active"}
            disabled={!activeUniverse}
            onClick={() => setMode("active")}
          >
            Active portfolio universe
          </button>
        )}
        {policy.modes.includes("custom") && (
          <button className="tab" data-active={mode === "custom"} onClick={() => setMode("custom")}>
            {policy.customModeLabel ?? "Custom universe"}
          </button>
        )}
      </div>
      {(stale || requiresSelection) && (
        <div className="workspace-scope-notice" data-stale={stale}>
          <span>
            {stale
              ? "The active universe changed. Current results still use the previous universe."
              : "Choose an active portfolio universe to use this workspace."}
          </span>
          {activeUniverse && (
            <button className="button secondary compact-button" type="button" onClick={applyActiveUniverse}>
              {stale ? "Apply new universe" : "Use active universe"}
            </button>
          )}
        </div>
      )}
      {mode === "custom" && (
        <WorkspaceCustomUniversePicker
          initial={commit?.mode === "custom" ? commit.universe : null}
          onApply={commitCustomUniverse}
          applyLabel={policy.customApplyLabel}
        />
      )}
    </section>
  );
}

function WorkspaceCustomUniversePicker({
  initial,
  onApply,
  applyLabel,
}: {
  initial: PortfolioUniverseSelection | null;
  onApply: (selection: PortfolioUniverseSelection) => void;
  applyLabel?: string;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [groups, setGroups] = useState(() => initial?.groups ?? []);
  const results = usePortfolioGroupSearch(debouncedSearch);
  const selected = useMemo(() => new Set(groups.map((group) => group.uid)), [groups]);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(handle);
  }, [search]);

  function toggle(row: Record<string, unknown>) {
    const uid = String(row.group_uid ?? row.uid ?? "").trim();
    if (!uid) return;
    if (selected.has(uid)) {
      setGroups((current) => current.filter((group) => group.uid !== uid));
      return;
    }
    setGroups((current) => [...current, {
      uid,
      label: String(row.display_name ?? row.unique_identifier ?? uid),
      identifier: String(row.unique_identifier ?? uid),
    }]);
  }

  return (
    <div className="workspace-custom-picker">
      <div className="active-universe-chips">
        {groups.map((group) => (
          <button type="button" key={group.uid} onClick={() => toggle({ uid: group.uid })}>
            {group.label} <X size={11} />
          </button>
        ))}
      </div>
      <label className="field workspace-custom-search">
        <span><Search size={13} /> Portfolio groups</span>
        <input
          className="input"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search groups for this workspace…"
        />
      </label>
      {debouncedSearch.length >= 2 && (
        <div className="context-search-results" role="listbox">
          {results.isFetching && <div className="search-message muted">Searching…</div>}
          {results.error && <div className="search-message danger">{results.error.message}</div>}
          {(results.data?.status === "ready" ? results.data.rows : []).map((row, index) => {
            const uid = String(row.group_uid ?? row.uid ?? "");
            return (
              <button
                className="search-row"
                type="button"
                key={`${uid}-${index}`}
                onClick={() => toggle(row)}
                role="option"
                aria-selected={selected.has(uid)}
              >
                <span><strong>{String(row.display_name ?? row.unique_identifier ?? uid)}</strong><small>{String(row.unique_identifier ?? uid)}</small></span>
                {selected.has(uid) && <Check size={14} />}
              </button>
            );
          })}
        </div>
      )}
      <button
        className="button primary compact-button"
        type="button"
        disabled={!groups.length}
        onClick={() => onApply({ groups, portfolioMode: "all-group-portfolios", portfolios: [] })}
      >
        {applyLabel ?? "Use custom universe"}
      </button>
    </div>
  );
}

function workspaceStorageKey(workspaceId: string): string {
  return `analytics-workspace:v1:workspace:${workspaceId}:scope`;
}

function initialWorkspaceState(
  policy: UniverseWorkspacePolicy,
  activeUniverse: ReturnType<typeof useActiveUniverseStore.getState>["activeUniverse"],
): { commit: WorkspaceUniverseCommit | null; mode: WorkspaceScopeMode } {
  const persisted = readWorkspaceCommit(policy.workspaceId);
  if (persisted && policy.modes.includes(persisted.mode)) {
    return { commit: persisted, mode: persisted.mode };
  }
  if (policy.defaultMode === "market") {
    return {
      commit: createWorkspaceCommit(policy.workspaceId, "market", null, null),
      mode: "market",
    };
  }
  if (policy.defaultMode === "active" && activeUniverse) {
    return {
      commit: createWorkspaceCommit(
        policy.workspaceId,
        "active",
        activeUniverse,
        activeUniverse.revision,
      ),
      mode: "active",
    };
  }
  return { commit: null, mode: policy.defaultMode };
}

function createWorkspaceCommit(
  workspaceId: string,
  mode: WorkspaceScopeMode,
  universe: PortfolioUniverseSelection | null,
  activeRevision: string | null,
): WorkspaceUniverseCommit {
  return {
    schemaVersion: 1,
    workspaceId,
    mode,
    universe,
    activeRevision,
    revision: createRevision(`workspace:${workspaceId}`),
    committedAt: new Date().toISOString(),
  };
}

function readWorkspaceCommit(workspaceId: string): WorkspaceUniverseCommit | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(workspaceStorageKey(workspaceId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceUniverseCommit;
    if (parsed.schemaVersion !== 1 || parsed.workspaceId !== workspaceId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeWorkspaceCommit(commit: WorkspaceUniverseCommit): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(workspaceStorageKey(commit.workspaceId), JSON.stringify(commit));
  } catch {
    // Workspace state remains usable in-memory when storage is unavailable.
  }
}
