import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

import {
  createRevision,
  normalizeUniverseSelection,
  sameUniverseSelection,
  type ActivePortfolioUniverse,
  type PortfolioUniverseSelection,
  type UniverseReference,
} from "./model";

export const ACTIVE_UNIVERSE_STORAGE_KEY =
  "analytics-workspace:v1:active-portfolio-universe";

type ActiveUniverseState = {
  activeUniverse: ActivePortfolioUniverse | null;
  commitUniverse: (selection: PortfolioUniverseSelection) => void;
  setGroups: (groups: UniverseReference[]) => void;
  setSingleGroup: (group: UniverseReference | null) => void;
  setPortfolioSubset: (portfolios: UniverseReference[]) => void;
  useAllGroupPortfolios: () => void;
  clearUniverse: () => void;
};

export const useActiveUniverseStore = create<ActiveUniverseState>()(
  persist(
    (set) => ({
      activeUniverse: null,
      commitUniverse: (selection) =>
        set((current) => ({
          activeUniverse: committedUniverse(selection, current.activeUniverse),
        })),
      setGroups: (groups) =>
        set((current) => ({
          activeUniverse: committedUniverse(
            {
              groups,
              portfolioMode: "all-group-portfolios",
              portfolios: [],
            },
            current.activeUniverse,
          ),
        })),
      setSingleGroup: (group) =>
        set((current) => ({
          activeUniverse: group
            ? committedUniverse(
                {
                  groups: [group],
                  portfolioMode: "all-group-portfolios",
                  portfolios: [],
                },
                current.activeUniverse,
              )
            : null,
        })),
      setPortfolioSubset: (portfolios) =>
        set((current) => {
          if (!current.activeUniverse) return current;
          return {
            activeUniverse: committedUniverse(
              {
                groups: current.activeUniverse.groups,
                portfolioMode: portfolios.length ? "explicit" : "all-group-portfolios",
                portfolios,
              },
              current.activeUniverse,
            ),
          };
        }),
      useAllGroupPortfolios: () =>
        set((current) => {
          if (!current.activeUniverse) return current;
          return {
            activeUniverse: committedUniverse(
              {
                groups: current.activeUniverse.groups,
                portfolioMode: "all-group-portfolios",
                portfolios: [],
              },
              current.activeUniverse,
            ),
          };
        }),
      clearUniverse: () => set({ activeUniverse: null }),
    }),
    {
      name: ACTIVE_UNIVERSE_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(activeUniverseStorage),
      partialize: (state) => ({ activeUniverse: state.activeUniverse }),
    },
  ),
);

const fallbackStorageValues = new Map<string, string>();
const fallbackStorage: StateStorage = {
  getItem: (name) => fallbackStorageValues.get(name) ?? null,
  setItem: (name, value) => {
    fallbackStorageValues.set(name, value);
  },
  removeItem: (name) => {
    fallbackStorageValues.delete(name);
  },
};

function activeUniverseStorage(): StateStorage {
  return {
    getItem: (name) => {
      try {
        return window.localStorage.getItem(name);
      } catch {
        return fallbackStorage.getItem(name);
      }
    },
    setItem: (name, value) => {
      try {
        window.localStorage.setItem(name, value);
      } catch {
        fallbackStorage.setItem(name, value);
      }
    },
    removeItem: (name) => {
      try {
        window.localStorage.removeItem(name);
      } catch {
        fallbackStorage.removeItem(name);
      }
    },
  };
}

function committedUniverse(
  selection: PortfolioUniverseSelection,
  current: ActivePortfolioUniverse | null,
): ActivePortfolioUniverse | null {
  const normalized = normalizeUniverseSelection(selection);
  if (!normalized.groups.length && !normalized.portfolios.length) return null;
  if (current && sameUniverseSelection(current, normalized)) return current;
  return {
    ...normalized,
    schemaVersion: 1,
    revision: createRevision("active-universe"),
    committedAt: new Date().toISOString(),
  };
}
