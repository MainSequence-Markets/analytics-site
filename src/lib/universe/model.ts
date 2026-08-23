export type UniverseReference = {
  uid: string;
  label: string;
  identifier?: string | null;
};

export type PortfolioUniverseSelection = {
  groups: UniverseReference[];
  portfolioMode: "all-group-portfolios" | "explicit";
  portfolios: UniverseReference[];
};

export type ActivePortfolioUniverse = PortfolioUniverseSelection & {
  schemaVersion: 1;
  revision: string;
  committedAt: string;
};

export type WorkspaceScopeMode = "market" | "active" | "custom";

export type WorkspaceUniverseCommit = {
  schemaVersion: 1;
  workspaceId: string;
  mode: WorkspaceScopeMode;
  universe: PortfolioUniverseSelection | null;
  activeRevision: string | null;
  revision: string;
  committedAt: string;
};

export function normalizeUniverseSelection(
  selection: PortfolioUniverseSelection,
): PortfolioUniverseSelection {
  const groups = uniqueReferences(selection.groups);
  const portfolios = uniqueReferences(selection.portfolios);
  return {
    groups,
    portfolioMode:
      selection.portfolioMode === "explicit" && portfolios.length
        ? "explicit"
        : "all-group-portfolios",
    portfolios:
      selection.portfolioMode === "explicit" && portfolios.length ? portfolios : [],
  };
}

export function sameUniverseSelection(
  left: PortfolioUniverseSelection | null | undefined,
  right: PortfolioUniverseSelection | null | undefined,
): boolean {
  if (!left || !right) return left === right;
  const normalizedLeft = normalizeUniverseSelection(left);
  const normalizedRight = normalizeUniverseSelection(right);
  return (
    normalizedLeft.portfolioMode === normalizedRight.portfolioMode &&
    sameReferences(normalizedLeft.groups, normalizedRight.groups) &&
    sameReferences(normalizedLeft.portfolios, normalizedRight.portfolios)
  );
}

export function universeGroupUids(
  selection: PortfolioUniverseSelection | null | undefined,
): string[] {
  return selection?.groups.map((group) => group.uid) ?? [];
}

export function universePortfolioUids(
  selection: PortfolioUniverseSelection | null | undefined,
): string[] {
  return selection?.portfolioMode === "explicit"
    ? selection.portfolios.map((portfolio) => portfolio.uid)
    : [];
}

export function universeLabel(
  selection: PortfolioUniverseSelection | null | undefined,
): string {
  if (!selection?.groups.length && !selection?.portfolios.length) return "No active universe";
  if (selection.groups.length === 1 && !selection.portfolios.length) {
    return selection.groups[0].label;
  }
  const parts: string[] = [];
  if (selection.groups.length) {
    parts.push(`${selection.groups.length} group${selection.groups.length === 1 ? "" : "s"}`);
  }
  if (selection.portfolioMode === "explicit" && selection.portfolios.length) {
    parts.push(
      `${selection.portfolios.length} portfolio${selection.portfolios.length === 1 ? "" : "s"}`,
    );
  }
  return parts.join(" · ");
}

export function createRevision(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${prefix}:${Date.now()}:${random}`;
}

function uniqueReferences(references: UniverseReference[]): UniverseReference[] {
  const byUid = new Map<string, UniverseReference>();
  for (const reference of references) {
    const uid = reference.uid.trim();
    if (!uid) continue;
    byUid.set(uid, {
      uid,
      label: reference.label.trim() || uid,
      identifier: reference.identifier?.trim() || null,
    });
  }
  return [...byUid.values()].sort((left, right) => left.uid.localeCompare(right.uid));
}

function sameReferences(left: UniverseReference[], right: UniverseReference[]): boolean {
  return (
    left.length === right.length &&
    left.every((reference, index) => reference.uid === right[index]?.uid)
  );
}
