import { Check, ChevronDown, Layers3, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";
import { usePortfolioGroupSearch } from "./api";
import {
  universeLabel,
  type UniverseReference,
} from "@/lib/universe/model";

export function ActiveUniverseControl() {
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const commitUniverse = useActiveUniverseStore((state) => state.commitUniverse);
  const clearUniverse = useActiveUniverseStore((state) => state.clearUniverse);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [draftGroups, setDraftGroups] = useState<UniverseReference[]>(
    () => activeUniverse?.groups ?? [],
  );

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(handle);
  }, [search]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const groupUids = [
      ...params.getAll("group_uid"),
      ...(params.get("group_uids") ?? "").split(","),
    ].map((value) => value.trim()).filter(Boolean);
    if (!groupUids.length || activeUniverse) return;
    const groupLabel = params.get("group_label")?.trim();
    const groupIdentifier = params.get("group_identifier")?.trim();
    const portfolioUids = (params.get("portfolio_uids") ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    commitUniverse({
      groups: groupUids.map((uid, index) => ({
        uid,
        label: index === 0 && groupLabel ? groupLabel : uid,
        identifier: index === 0 ? groupIdentifier || uid : uid,
      })),
      portfolioMode: portfolioUids.length ? "explicit" : "all-group-portfolios",
      portfolios: portfolioUids.map((uid) => ({ uid, label: uid, identifier: uid })),
    });
  }, [activeUniverse, commitUniverse]);

  const groups = usePortfolioGroupSearch(debouncedSearch);
  const selectedUids = useMemo(
    () => new Set(draftGroups.map((group) => group.uid)),
    [draftGroups],
  );
  const groupFrameError =
    groups.data?.status === "error"
      ? groups.data.error ??
        String(groups.data.rows[0]?.message ?? "Portfolio-group search is unavailable.")
      : null;

  function toggleGroup(row: Record<string, unknown>) {
    const uid = String(row.group_uid ?? row.uid ?? "").trim();
    if (!uid) return;
    if (selectedUids.has(uid)) {
      setDraftGroups((current) => current.filter((group) => group.uid !== uid));
      return;
    }
    const label = String(
      row.display_name ?? row.unique_identifier ?? row.group_name ?? uid,
    );
    setDraftGroups((current) => [
      ...current,
      {
        uid,
        label,
        identifier: String(row.unique_identifier ?? uid),
      },
    ]);
  }

  function apply() {
    if (!draftGroups.length) clearUniverse();
    else {
      commitUniverse({
        groups: draftGroups,
        portfolioMode: "all-group-portfolios",
        portfolios: [],
      });
    }
    setSearch("");
    setDebouncedSearch("");
    setOpen(false);
  }

  function toggleOpen() {
    if (!open) setDraftGroups(activeUniverse?.groups ?? []);
    setOpen((value) => !value);
  }

  return (
    <div className="active-universe-control">
      <button
        className="active-universe-trigger"
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-controls="active-universe-picker"
      >
        <Layers3 size={14} />
        <span>
          <small>Active universe</small>
          <strong>{universeLabel(activeUniverse)}</strong>
        </span>
        <ChevronDown size={13} />
      </button>
      {open && (
        <div className="active-universe-popover command-center-theme-surface" id="active-universe-picker">
          <header>
            <div>
              <strong>Active portfolio universe</strong>
              <span>Choose one or more portfolio groups. This selection follows every Portfolio Analytics page.</span>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close universe picker">
              <X size={15} />
            </button>
          </header>
          {draftGroups.length > 0 && (
            <div className="active-universe-chips" aria-label="Selected portfolio groups">
              {draftGroups.map((group) => (
                <button type="button" key={group.uid} onClick={() => toggleGroup({ uid: group.uid })}>
                  {group.label} <X size={11} />
                </button>
              ))}
            </div>
          )}
          <label className="field context-search-field">
            <span><Search size={13} /> Add portfolio group</span>
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search group name or identifier…"
              role="combobox"
              aria-expanded={debouncedSearch.length >= 2}
              aria-controls="active-universe-results"
              autoComplete="off"
              autoFocus
            />
          </label>
          {debouncedSearch.length >= 2 && (
            <div className="context-search-results" id="active-universe-results" role="listbox">
              {groups.isFetching && <div className="search-message muted">Searching…</div>}
              {groups.error && <div className="search-message danger">{groups.error.message}</div>}
              {groupFrameError && <div className="search-message danger">{groupFrameError}</div>}
              {!groups.isFetching && !groups.error && !groupFrameError && groups.data?.rows.length === 0 && (
                <div className="search-message muted">No matching portfolio groups.</div>
              )}
              {(groups.data?.status === "ready" ? groups.data.rows : []).map((row, index) => {
                const uid = String(row.group_uid ?? row.uid ?? "");
                const label = String(row.display_name ?? row.unique_identifier ?? uid);
                return (
                  <button
                    className="search-row"
                    key={`${uid}-${index}`}
                    type="button"
                    onClick={() => toggleGroup(row)}
                    disabled={!uid}
                    role="option"
                    aria-selected={selectedUids.has(uid)}
                  >
                    <span><strong>{label}</strong><small>{String(row.unique_identifier ?? uid)}</small></span>
                    {selectedUids.has(uid) && <Check size={14} />}
                  </button>
                );
              })}
            </div>
          )}
          <footer>
            <button className="button ghost" type="button" onClick={() => setDraftGroups([])}>
              Clear draft
            </button>
            <button className="button primary" type="button" onClick={apply}>
              Use universe
            </button>
          </footer>
        </div>
      )}
    </div>
  );
}
