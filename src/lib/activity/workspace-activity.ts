import { useSyncExternalStore } from "react";

export type WorkspaceActivityStatus =
  | "idle"
  | "queued"
  | "loading"
  | "partial"
  | "ready"
  | "error";

export type WorkspaceActivityEntry = {
  id: string;
  owner: string;
  label: string;
  navigationHref?: string;
  status: WorkspaceActivityStatus;
  source?: "none" | "local-storage" | "network";
  completedStages?: string[];
  pendingStages?: string[];
  error?: string | null;
};

const listeners = new Set<() => void>();
let owners = new Map<string, WorkspaceActivityEntry[]>();
let snapshot: WorkspaceActivityEntry[] = [];

export function publishWorkspaceActivity(
  owner: string,
  entries: Omit<WorkspaceActivityEntry, "owner">[],
): void {
  owners = new Map(owners);
  owners.set(owner, entries.map((entry) => ({ ...entry, owner })));
  publish();
}

export function clearWorkspaceActivity(owner: string): void {
  if (!owners.has(owner)) return;
  owners = new Map(owners);
  owners.delete(owner);
  publish();
}

export function useWorkspaceActivity(): WorkspaceActivityEntry[] {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => snapshot,
  );
}

export function calculatingWorkspaceHrefs(
  entries: readonly WorkspaceActivityEntry[],
): Set<string> {
  return new Set(
    entries
      .filter((entry) => entry.status === "queued" || entry.status === "loading")
      .map((entry) => entry.navigationHref)
      .filter((href): href is string => Boolean(href)),
  );
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(): void {
  snapshot = [...owners.values()].flat();
  for (const listener of listeners) listener();
}
