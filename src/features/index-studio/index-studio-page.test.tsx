import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DraftRequest } from "./index-studio-model";
import { IndexStudioPage } from "./index-studio-page";

const mutationCalls = vi.hoisted(() => [] as DraftRequest[]);

vi.mock("@/lib/async-resource", () => ({
  useAsyncResource: ({ key }: { key: unknown[] }) => {
    const marker = key.join(":");
    const data = marker.includes("index-types")
      ? { results: [{ index_type: "interest_rate", display_name: "Interest Rate" }] }
      : marker.includes("catalog")
        ? {
            count: 1,
            limit: 50,
            offset: 0,
            results: [{
              uid: "11111111-1111-1111-1111-111111111111",
              unique_identifier: "MX_TEST_INDEX",
              index_type: "interest_rate",
              display_name: "Mexico Test Index",
              calculation_method: "formula",
              value_format: "decimal",
              description: "Test formula",
            }],
          }
        : undefined;
    return { data, error: null, isLoading: false, isFetching: false, refetch: vi.fn() };
  },
  useAsyncMutation: () => ({
    data: undefined,
    error: null,
    isPending: false,
    mutate: (variables: DraftRequest) => mutationCalls.push(variables),
    mutateAsync: vi.fn(),
  }),
}));

vi.mock("./index-catalog-grid", () => ({
  IndexCatalogGrid: ({ rows }: { rows: Array<{ display_name: string }> }) => <div data-testid="index-catalog-grid">{rows.map((row) => row.display_name).join(", ")}</div>,
}));

vi.mock("./formula-editor", () => ({
  FormulaEditor: () => <div data-testid="formula-editor">Formula editor</div>,
}));

beforeEach(() => {
  Object.defineProperty(window, "localStorage", { configurable: true, value: memoryStorage() });
});

afterEach(() => {
  cleanup();
  mutationCalls.length = 0;
  window.localStorage.clear();
});

describe("IndexStudioPage", () => {
  it("opens to the Index catalog with a real creation action", () => {
    render(<MemoryRouter><IndexStudioPage mode="catalog" /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Index Studio" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /New Index/ })).toBeTruthy();
    expect(screen.getByTestId("index-catalog-grid").textContent).toContain("Mexico Test Index");
    expect(screen.queryByText(/butterfly/i)).toBeNull();
  });

  it("orders identity before formula calculation and exposes only registered index types", () => {
    const { container } = render(<MemoryRouter><IndexStudioPage mode="new" /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Create Index" })).toBeTruthy();
    expect(screen.getByText("Index identity")).toBeTruthy();
    expect(screen.getByText("Formula calculation")).toBeTruthy();
    expect(screen.getByTestId("formula-editor")).toBeTruthy();
    expect(fieldRows(container, "Index identity")).toEqual([
      ["Display name", "Business identifier"],
      ["Index type", "Display format"],
      ["Value suffix"],
    ]);
    expect(screen.getByLabelText("Index type").tagName).toBe("SELECT");
    expect(screen.getByRole("option", { name: "Interest Rate" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Custom engine/ })).toBeNull();
    expect(screen.queryByLabelText("Calculation method")).toBeNull();
    expect(screen.queryByText("Custom engine")).toBeNull();
    expect(screen.queryByText(/belly|wing|selector|coefficient/i)).toBeNull();
  });

  it("restores stale custom drafts as formula authoring drafts", () => {
    window.localStorage.setItem("mainsequence.index-studio.workflow.v3", JSON.stringify({
      identity: {
        unique_identifier: "CUSTOM_INDEX",
        display_name: "Custom Index",
        index_type: "interest_rate",
        calculation_method: "custom",
      },
      formula: { formula: "1 + 1" },
      bindings: [],
    }));

    render(<MemoryRouter><IndexStudioPage mode="new" /></MemoryRouter>);

    expect(screen.getByText("Formula calculation")).toBeTruthy();
    expect(screen.queryByText("Custom calculation")).toBeNull();
    expect(screen.getAllByText("Formula").length).toBeGreaterThan(0);
  });
});

function fieldRows(container: HTMLElement, panelTitle: string): string[][] {
  const panel = [...container.querySelectorAll<HTMLElement>(".panel")]
    .find((candidate) => candidate.querySelector(".panel-title")?.textContent === panelTitle);
  return [...(panel?.querySelectorAll<HTMLElement>(".index-studio-field-row") ?? [])]
    .map((row) => [...row.querySelectorAll<HTMLElement>(".field > span")].map((label) => label.textContent ?? ""));
}

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, value); },
  };
}
