import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { EditorState, RangeSetBuilder, StateEffect, StateField } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  keymap,
  placeholder,
  type DecorationSet,
} from "@codemirror/view";
import { Database, LoaderCircle, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { coreApiGet } from "@/lib/runtime/markets-runtime";
import { useAsyncResource } from "@/lib/async-resource";

import {
  FormulaObservablesSchema,
  FormulaSourceSearchSchema,
  bindingFromObservable,
  type FormulaBinding,
  type FormulaSourceSearch,
  type FormulaSourceOption,
} from "./index-studio-model";

const FORMULA_SOURCE_SEARCH_STORAGE_KEY = "analytics-workspace:index-studio:formula-source-search:v2";
const FORMULA_SOURCE_SEARCH_STORAGE_TTL = 24 * 60 * 60_000;
const FORMULA_SOURCE_SEARCH_STORAGE_MAX_ENTRIES = 40;
const FORMULA_SOURCE_CATALOG_STORAGE_KEY = "analytics-workspace:index-studio:formula-source-catalog:v1";
const FORMULA_SOURCE_CATALOG_STORAGE_TTL = 30 * 60_000;

type FormulaSourceKind = "all" | "asset" | "index";
type PersistedFormulaSourceSearch = {
  kind: FormulaSourceKind;
  query: string;
  storedAt: number;
  data: FormulaSourceSearch;
};

type PendingFormulaSource = {
  id: number;
  expression: string;
  source: FormulaSourceOption;
};

type DecoratedReference =
  | { status: "ready"; expression: string; binding: FormulaBinding }
  | { status: "resolving"; expression: string; pending: PendingFormulaSource };

type DecorationConfig = {
  bindings: FormulaBinding[];
  pending: PendingFormulaSource[];
  onClick: (binding: FormulaBinding) => void;
};

const setBindings = StateEffect.define<DecorationConfig>();
const emptyDecorationConfig: DecorationConfig = {
  bindings: [],
  pending: [],
  onClick: () => undefined,
};

const bindingConfig = StateField.define<DecorationConfig>({
  create: () => emptyDecorationConfig,
  update(value, transaction) {
    const effect = transaction.effects.find((item) => item.is(setBindings));
    return effect?.value ?? value;
  },
});

class ReferenceWidget extends WidgetType {
  constructor(
    readonly reference: DecoratedReference,
    readonly onClick: (binding: FormulaBinding) => void,
  ) {
    super();
  }

  eq(other: ReferenceWidget) {
    return other.reference.expression === this.reference.expression
      && other.reference.status === this.reference.status;
  }

  toDOM() {
    const source = this.reference.status === "ready"
      ? this.reference.binding.source_reference
      : { type: this.reference.pending.source.kind };
    const label = this.reference.status === "ready"
      ? this.reference.binding.source_label
      : this.reference.pending.source.label;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "index-formula-token";
    button.dataset.kind = source.type;
    button.dataset.status = this.reference.status;
    button.title = this.reference.status === "ready"
      ? `${this.reference.binding.expression}\n${this.reference.binding.table_label}`
      : "Resolving available data in the background";
    button.textContent = this.reference.status === "ready"
      ? `${source.type === "asset" ? "A" : "I"} · ${label} · ${this.reference.binding.observable}`
      : `${source.type === "asset" ? "A" : "I"} · ${label} · resolving`;
    if (this.reference.status === "resolving") button.setAttribute("aria-busy", "true");
    button.addEventListener("mousedown", (event) => event.preventDefault());
    if (this.reference.status === "ready") {
      const binding = this.reference.binding;
      button.addEventListener("click", () => this.onClick(binding));
    }
    return button;
  }

  ignoreEvent() {
    return false;
  }
}

const bindingDecorations = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    const effect = transaction.effects.find((item) => item.is(setBindings));
    if (!effect && !transaction.docChanged) return value;
    const config = effect?.value ?? transaction.startState.field(bindingConfig);
    return decorationsFor(transaction.state.doc.toString(), config);
  },
  provide: (field) => EditorView.decorations.from(field),
});

function decorationsFor(document: string, config: DecorationConfig) {
  const references: DecoratedReference[] = [
    ...config.bindings.map((binding): DecoratedReference => ({
      status: "ready",
      expression: binding.expression,
      binding,
    })),
    ...config.pending.map((pending): DecoratedReference => ({
      status: "resolving",
      expression: pending.expression,
      pending,
    })),
  ];
  const ranges: Array<{ from: number; to: number; reference: DecoratedReference }> = [];
  for (const reference of references) {
    let from = document.indexOf(reference.expression);
    while (from >= 0) {
      ranges.push({ from, to: from + reference.expression.length, reference });
      from = document.indexOf(reference.expression, from + reference.expression.length);
    }
  }
  ranges.sort((left, right) => left.from - right.from || left.to - right.to);
  const builder = new RangeSetBuilder<Decoration>();
  let previousEnd = -1;
  for (const range of ranges) {
    if (range.from < previousEnd) continue;
    builder.add(
      range.from,
      range.to,
      Decoration.replace({
        widget: new ReferenceWidget(range.reference, config.onClick),
        inclusive: false,
      }),
    );
    previousEnd = range.to;
  }
  return builder.finish();
}

export function FormulaEditor({
  value,
  bindings,
  onChange,
  onBindingsChange,
  readOnly = false,
}: {
  value: string;
  bindings: FormulaBinding[];
  onChange: (value: string) => void;
  onBindingsChange: (bindings: FormulaBinding[]) => void;
  readOnly?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | undefined>(undefined);
  const changeRef = useRef(onChange);
  const bindingsRef = useRef(bindings);
  const initialValueRef = useRef(value);
  const pendingSequenceRef = useRef(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [insertAt, setInsertAt] = useState(0);
  const [query, setQuery] = useState("");
  const [sourceKind, setSourceKind] = useState<FormulaSourceKind>("all");
  const [pendingSources, setPendingSources] = useState<PendingFormulaSource[]>([]);
  const [inspected, setInspected] = useState<FormulaBinding>();
  const settledQuery = useDebouncedValue(query.trim(), 220);

  const sourceCatalog = useAsyncResource({
    key: ["index-studio", "formula-source-catalog"],
    enabled: !readOnly,
    staleTime: FORMULA_SOURCE_CATALOG_STORAGE_TTL,
    loader: async (signal) => {
      const persisted = readPersistedFormulaSourceCatalog();
      if (persisted) return persisted;
      const response = FormulaSourceSearchSchema.parse(await coreApiGet<unknown>(
        "/workspace/index-studio/formula-sources/catalog",
        {},
        signal,
      ));
      persistFormulaSourceCatalog(response);
      return response;
    },
  });

  useEffect(() => {
    changeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    bindingsRef.current = bindings;
  }, [bindings]);

  const sourceSearch = useAsyncResource({
    key: [
      "index-studio",
      "formula-source-search",
      sourceKind,
      settledQuery,
      sourceCatalog.data ? "catalog-ready" : "catalog-pending",
    ],
    enabled: pickerOpen && settledQuery.length >= 2,
    staleTime: 5 * 60_000,
    loader: async (signal) => {
      const catalog = sourceCatalog.data ?? readPersistedFormulaSourceCatalog();
      if (catalog) {
        const localResults = searchFormulaSourceCatalog(catalog, sourceKind, settledQuery, 20);
        if (localResults.length) return { results: localResults };
      }
      const persisted = readPersistedFormulaSourceSearch(sourceKind, settledQuery);
      if (persisted) return persisted;
      const response = FormulaSourceSearchSchema.parse(await coreApiGet<unknown>(
        "/workspace/index-studio/formula-sources/search",
        { query: settledQuery, kind: sourceKind, limit: 20 },
        signal,
      ));
      persistFormulaSourceSearch(sourceKind, settledQuery, response);
      return response;
    },
  });

  useEffect(() => {
    if (!hostRef.current) return;
    const openPicker = (position: number) => {
      setInsertAt(position);
      setQuery("");
      setPickerOpen(true);
    };
    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        placeholder("Add a source, then combine references with +, −, ×, ÷, ** and parentheses"),
        bindingConfig,
        bindingDecorations,
        EditorView.lineWrapping,
        EditorView.editable.of(!readOnly),
        EditorState.readOnly.of(readOnly),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changeRef.current(update.state.doc.toString());
        }),
        EditorView.domEventHandlers({
          keydown(event, view) {
            if (!readOnly && event.key === "@") {
              event.preventDefault();
              openPicker(view.state.selection.main.head);
              return true;
            }
            return false;
          },
        }),
      ],
    });
    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = undefined;
    };
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: setBindings.of({ bindings, pending: pendingSources, onClick: setInspected }),
    });
  }, [bindings, pendingSources]);

  const openPicker = () => {
    setInsertAt(viewRef.current?.state.selection.main.head ?? value.length);
    setQuery("");
    setPickerOpen(true);
  };

  const queueSource = (source: FormulaSourceOption) => {
    const view = viewRef.current;
    if (!view) return;
    const pendingId = ++pendingSequenceRef.current;
    const expression = `${source.kind}[${JSON.stringify(source.identifier)}].__pending_${pendingId}`;
    const currentDocument = view.state.doc.toString();
    const separatorBefore = insertAt > 0 && !/\s|\(|[+\-*/]/.test(currentDocument[insertAt - 1] ?? "") ? " " : "";
    view.dispatch({
      changes: { from: insertAt, insert: `${separatorBefore}${expression}` },
      selection: { anchor: insertAt + separatorBefore.length + expression.length },
    });
    setPendingSources((current) => [...current, { id: pendingId, expression, source }]);
    setPickerOpen(false);
    view.focus();
  };

  const completePendingSource = (
    pending: PendingFormulaSource,
    observable: Parameters<typeof bindingFromObservable>[1],
  ) => {
    const view = viewRef.current;
    if (!view) return;
    const from = view.state.doc.toString().indexOf(pending.expression);
    if (from < 0) {
      setPendingSources((current) => current.filter((item) => item.id !== pending.id));
      return;
    }
    const binding = bindingFromObservable(pending.source, observable);
    view.dispatch({
      changes: {
        from,
        to: from + pending.expression.length,
        insert: binding.expression,
      },
    });
    if (!bindingsRef.current.some((item) => item.expression === binding.expression)) {
      const nextBindings = [...bindingsRef.current, binding];
      bindingsRef.current = nextBindings;
      onBindingsChange(nextBindings);
    }
    setPendingSources((current) => current.filter((item) => item.id !== pending.id));
    view.focus();
  };

  const removePendingSource = (pending: PendingFormulaSource) => {
    const view = viewRef.current;
    if (view) {
      const from = view.state.doc.toString().indexOf(pending.expression);
      if (from >= 0) {
        view.dispatch({ changes: { from, to: from + pending.expression.length, insert: "" } });
      }
      view.focus();
    }
    setPendingSources((current) => current.filter((item) => item.id !== pending.id));
  };

  return (
    <div className="index-formula-editor">
      <div className="index-formula-editor-toolbar">
        <div>
          <strong>Formula</strong>
          <span>Use <kbd>@</kbd> or Add source. References remain bound to an exact MetaTable observable.</span>
        </div>
        {!readOnly && (
          <button className="button ghost compact-button" type="button" onClick={openPicker}>
            <Plus size={13} /> Add source
          </button>
        )}
      </div>
      <div className="index-formula-code" ref={hostRef} />

      {pendingSources.length > 0 && (
        <div className="index-formula-pending-list" aria-label="Sources resolving in background">
          {pendingSources.map((pending) => (
            <PendingSourceResolver
              key={pending.id}
              pending={pending}
              onChoose={completePendingSource}
              onRemove={removePendingSource}
            />
          ))}
        </div>
      )}

      {inspected && (
        <div className="index-formula-inspector">
          <Database size={14} />
          <div>
            <strong>{inspected.source_label} · {inspected.observable}</strong>
            <span>{inspected.table_label}</span>
            <code>{inspected.expression}</code>
          </div>
          <button type="button" aria-label="Close source detail" onClick={() => setInspected(undefined)}><X size={13} /></button>
        </div>
      )}

      {pickerOpen && (
        <div className="index-formula-picker">
          <div className="index-formula-picker-head">
            <div>
              <strong>Add a formula source</strong>
              <span>Select an identity and continue writing. Its available data resolves in the background.</span>
            </div>
            <button type="button" aria-label="Close source picker" onClick={() => setPickerOpen(false)}><X size={14} /></button>
          </div>
          <div className="index-formula-search-row">
            <label className="index-studio-search-input">
              <Search size={14} />
              <input autoFocus className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by identifier or name…" />
            </label>
            <select className="select" value={sourceKind} onChange={(event) => setSourceKind(event.target.value as typeof sourceKind)}>
              <option value="all">Assets and Indexes</option>
              <option value="asset">Assets</option>
              <option value="index">Indexes</option>
            </select>
          </div>
          <div className="index-formula-picker-results">
            {settledQuery.length < 2 && <span className="muted">Type at least two characters.</span>}
            {sourceSearch.isFetching && <span className="muted">Searching identities…</span>}
            {sourceSearch.error && <span className="error-text">{sourceSearch.error.message}</span>}
            {!sourceSearch.isFetching && !sourceSearch.error && settledQuery.length >= 2 && sourceSearch.data?.results.length === 0 && (
              <span className="muted">No matching Assets or Indexes. Try an identifier or instrument name.</span>
            )}
            {sourceSearch.data?.results.map((source) => (
              <button key={`${source.kind}:${source.uid}`} type="button" onClick={() => queueSource(source)}>
                <span className="chip">{source.kind}</span>
                <strong>{source.label}</strong>
                <code>{source.identifier}</code>
                <small>{source.type_code || "Unclassified"}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PendingSourceResolver({
  pending,
  onChoose,
  onRemove,
}: {
  pending: PendingFormulaSource;
  onChoose: (
    pending: PendingFormulaSource,
    observable: Parameters<typeof bindingFromObservable>[1],
  ) => void;
  onRemove: (pending: PendingFormulaSource) => void;
}) {
  const automaticallyChosen = useRef(false);
  const observables = useAsyncResource({
    key: ["index-studio", "formula-observables", pending.source.kind, pending.source.uid],
    staleTime: 30 * 60_000,
    loader: async (signal) => FormulaObservablesSchema.parse(await coreApiGet<unknown>(
      `/workspace/index-studio/formula-sources/${pending.source.kind}/${pending.source.uid}/observables`,
      {},
      signal,
    )),
  });

  useEffect(() => {
    if (automaticallyChosen.current || observables.data?.results.length !== 1) return;
    automaticallyChosen.current = true;
    onChoose(pending, observables.data.results[0]);
  }, [observables.data, onChoose, pending]);

  return (
    <div className="index-formula-pending-source">
      <span className="chip">{pending.source.kind}</span>
      <strong>{pending.source.label}</strong>
      {observables.isFetching && (
        <span className="index-formula-pending-status">
          <LoaderCircle className="spin" size={13} /> Finding available data…
        </span>
      )}
      {observables.error && (
        <span className="error-text">Could not resolve data: {observables.error.message}</span>
      )}
      {observables.data && observables.data.results.length > 1 && (
        <select
          aria-label={`Data for ${pending.source.label}`}
          className="select"
          defaultValue=""
          onChange={(event) => {
            const observable = observables.data?.results[Number(event.target.value)];
            if (observable) onChoose(pending, observable);
          }}
        >
          <option value="" disabled>Choose data</option>
          {observables.data.results.map((observable, index) => (
            <option key={`${observable.meta_table_uid}:${observable.observable}`} value={index}>
              {observable.observable} · {observable.table_label}
            </option>
          ))}
        </select>
      )}
      {observables.data?.results.length === 0 && (
        <span className="muted">No compatible numeric time-series data was found.</span>
      )}
      <button type="button" aria-label={`Remove ${pending.source.label}`} onClick={() => onRemove(pending)}>
        <X size={13} />
      </button>
    </div>
  );
}

function useDebouncedValue<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [delay, value]);
  return settled;
}

function readPersistedFormulaSourceSearch(
  kind: FormulaSourceKind,
  query: string,
): FormulaSourceSearch | undefined {
  if (typeof window === "undefined") return undefined;
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return undefined;
  try {
    const raw = window.localStorage.getItem(FORMULA_SOURCE_SEARCH_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { version?: unknown; entries?: unknown };
    if (parsed.version !== 1 || !Array.isArray(parsed.entries)) return undefined;
    const now = Date.now();
    for (const value of parsed.entries) {
      if (!value || typeof value !== "object") continue;
      const entry = value as Partial<PersistedFormulaSourceSearch>;
      if (
        entry.kind !== kind
        || entry.query !== normalized
        || typeof entry.storedAt !== "number"
        || now - entry.storedAt > FORMULA_SOURCE_SEARCH_STORAGE_TTL
      ) continue;
      const result = FormulaSourceSearchSchema.safeParse(entry.data);
      if (result.success) return result.data;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function persistFormulaSourceSearch(
  kind: FormulaSourceKind,
  query: string,
  data: FormulaSourceSearch,
): void {
  if (typeof window === "undefined") return;
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return;
  try {
    const raw = window.localStorage.getItem(FORMULA_SOURCE_SEARCH_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) as { version?: unknown; entries?: unknown } : undefined;
    const entries = parsed?.version === 1 && Array.isArray(parsed.entries)
      ? parsed.entries.filter((value): value is PersistedFormulaSourceSearch => (
        Boolean(value)
        && typeof value === "object"
        && (value as PersistedFormulaSourceSearch).kind !== undefined
      ))
      : [];
    const nextEntry: PersistedFormulaSourceSearch = {
      kind,
      query: normalized,
      storedAt: Date.now(),
      data,
    };
    const nextEntries = [
      nextEntry,
      ...entries.filter((entry) => entry.kind !== kind || entry.query !== normalized),
    ].slice(0, FORMULA_SOURCE_SEARCH_STORAGE_MAX_ENTRIES);
    window.localStorage.setItem(
      FORMULA_SOURCE_SEARCH_STORAGE_KEY,
      JSON.stringify({ version: 1, entries: nextEntries }),
    );
  } catch {
    // Storage is an optimization; the network search remains authoritative.
  }
}

function readPersistedFormulaSourceCatalog(): FormulaSourceSearch | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(FORMULA_SOURCE_CATALOG_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { storedAt?: unknown; data?: unknown };
    if (
      typeof parsed.storedAt !== "number"
      || Date.now() - parsed.storedAt > FORMULA_SOURCE_CATALOG_STORAGE_TTL
    ) return undefined;
    const result = FormulaSourceSearchSchema.safeParse(parsed.data);
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

function persistFormulaSourceCatalog(data: FormulaSourceSearch): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      FORMULA_SOURCE_CATALOG_STORAGE_KEY,
      JSON.stringify({ storedAt: Date.now(), data }),
    );
  } catch {
    // Storage is an optimization; bounded server search remains available.
  }
}

function searchFormulaSourceCatalog(
  catalog: FormulaSourceSearch,
  kind: FormulaSourceKind,
  query: string,
  limit: number,
): FormulaSourceOption[] {
  const needle = compactSearchText(query);
  if (!needle) return [];
  return catalog.results
    .filter((source) => kind === "all" || source.kind === kind)
    .map((source) => {
      const identifier = compactSearchText(source.identifier);
      const label = compactSearchText(source.label);
      const typeCode = compactSearchText(source.type_code ?? "");
      if (!identifier.includes(needle) && !label.includes(needle) && !typeCode.includes(needle)) {
        return undefined;
      }
      const rank = identifier === needle
        ? 0
        : identifier.startsWith(needle)
          ? 1
          : identifier.includes(needle)
            ? 2
            : label.startsWith(needle)
              ? 3
              : 4;
      return { source, rank, identifier, label };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((left, right) => (
      left.rank - right.rank
      || left.label.localeCompare(right.label)
      || left.identifier.localeCompare(right.identifier)
      || left.source.uid.localeCompare(right.source.uid)
    ))
    .slice(0, limit)
    .map((item) => item.source);
}

function compactSearchText(value: string): string {
  return value.normalize("NFKD").replace(/[\W_]+/gu, "").toLocaleLowerCase();
}
