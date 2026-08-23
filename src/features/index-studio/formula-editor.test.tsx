import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormulaEditor } from "./formula-editor";

const apiGet = vi.hoisted(() => vi.fn());

vi.mock("@/lib/runtime/markets-runtime", () => ({
  coreApiGet: apiGet,
}));

beforeEach(() => {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: memoryStorage(),
  });
  window.localStorage.setItem(
    "analytics-workspace:index-studio:formula-source-catalog:v1",
    JSON.stringify({
      storedAt: Date.now(),
      data: {
        results: [{
          uid: "11111111-1111-1111-1111-111111111111",
          identifier: "M_BONOS_280302",
          label: "M_BONOS_280302",
          kind: "asset",
          type_code: "bond",
        }],
      },
    }),
  );
});

afterEach(() => {
  cleanup();
  apiGet.mockReset();
  window.localStorage.clear();
});

describe("FormulaEditor", () => {
  it("closes source search and resolves available data behind the editor", async () => {
    let resolveObservables: ((value: unknown) => void) | undefined;
    apiGet.mockImplementation((path: string) => {
      if (path.includes("/observables")) {
        return new Promise((resolve) => { resolveObservables = resolve; });
      }
      throw new Error(`Unexpected request ${path}`);
    });
    const onChange = vi.fn();
    const onBindingsChange = vi.fn();

    render(
      <FormulaEditor
        value=""
        bindings={[]}
        onChange={onChange}
        onBindingsChange={onBindingsChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Add source/i }));
    fireEvent.change(screen.getByPlaceholderText("Search by identifier or name…"), {
      target: { value: "MBONO" },
    });
    const source = await screen.findByRole("button", { name: /M_BONOS_280302/i });
    fireEvent.click(source);

    expect(screen.queryByText(/Choose data for/i)).toBeNull();
    expect(screen.getByText("Finding available data…")).toBeTruthy();
    expect(onChange.mock.calls.at(-1)?.[0]).toContain(".__pending_");

    await act(async () => {
      resolveObservables?.({
        source: {
          uid: "11111111-1111-1111-1111-111111111111",
          identifier: "M_BONOS_280302",
          label: "M_BONOS_280302",
          kind: "asset",
          type_code: "bond",
        },
        results: [
          {
            meta_table_uid: "22222222-2222-2222-2222-222222222222",
            table_identifier: "vector",
            table_label: "Valmer vector",
            observable: "yield",
            data_type: "float64",
            reference_expression: 'asset["M_BONOS_280302"].yield',
          },
          {
            meta_table_uid: "22222222-2222-2222-2222-222222222222",
            table_identifier: "vector",
            table_label: "Valmer vector",
            observable: "price",
            data_type: "float64",
            reference_expression: 'asset["M_BONOS_280302"].price',
          },
        ],
      });
    });

    await waitFor(() => expect(screen.getByLabelText("Data for M_BONOS_280302")).toBeTruthy());
    expect(onBindingsChange).not.toHaveBeenCalled();
  });
});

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
