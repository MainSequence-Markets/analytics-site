"use client";

import {
  ArrowLeft,
  CheckCircle2,
  CopyPlus,
  LoaderCircle,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  StopCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { FrameGrid } from "@/components/data-grid/frame-grid";
import { CollapsiblePanel } from "@/components/ui/collapsible-panel";
import { EmptyState, KpiGrid, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import { coreApiGet, coreApiPost } from "@/lib/runtime/markets-runtime";
import { useAsyncMutation, useAsyncResource } from "@/lib/async-resource";
import type { TabularFrame } from "@/lib/api/types";

import { FormulaEditor } from "./formula-editor";
import { IndexCatalogGrid } from "./index-catalog-grid";
import {
  FormulaDetailSchema,
  IndexCatalogSchema,
  IndexDetailSchema,
  IndexTypeListSchema,
  LifecycleResponseSchema,
  PreviewResponseSchema,
  SaveResponseSchema,
  ValidationResponseSchema,
  bindingFromInput,
  createDefaultDraft,
  draftRequest,
  unresolvedReferences,
  usedBindings,
  type DraftRequest,
  type FormulaDetail,
  type IndexDetail,
  type IndexStudioDraft,
  type IndexTypeList,
  type PreviewResponse,
  type SaveResponse,
  type ValidationResponse,
} from "./index-studio-model";

const WORKFLOW_STORAGE_KEY = "mainsequence.index-studio.workflow.v3";
const INDEX_TYPES_STORAGE_KEY = "mainsequence.index-studio.index-types.v1";
const INDEX_TYPES_STORAGE_TTL = 24 * 60 * 60_000;

export function IndexStudioPage({ mode = "catalog" }: { mode?: "catalog" | "new" | "detail" }) {
  if (mode === "new") return <NewIndexView />;
  if (mode === "detail") return <IndexDetailView />;
  return <IndexCatalogView />;
}

function IndexCatalogView() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [indexType, setIndexType] = useState("");
  const [calculationMethod, setCalculationMethod] = useState("");
  const settledSearch = useDebouncedValue(search.trim(), 250);
  const catalog = useAsyncResource({
    key: ["index-studio", "catalog", settledSearch, indexType, calculationMethod],
    staleTime: 60_000,
    loader: async (signal) => IndexCatalogSchema.parse(await coreApiGet<unknown>(
      "/workspace/index-studio/indexes",
      {
        search: settledSearch,
        index_type: indexType || undefined,
        calculation_method: calculationMethod || undefined,
        limit: 50,
      },
      signal,
    )),
  });
  const indexTypes = useIndexTypes();

  return (
    <div className="index-studio-page">
      <PageHeader
        eyebrow="Tools"
        title="Index Studio"
        description="Create and operate market Indexes with explicit formulas, source data, and version history."
        actions={<button className="button" type="button" onClick={() => navigate("/index-studio/new")}><Plus size={15} /> New Index</button>}
      />
      <Panel
        title="Index catalog"
        note="Identity and methodology status only. Market history loads only when you explicitly preview a saved formula."
        actions={<button className="button ghost compact-button" type="button" onClick={() => catalog.refetch()}><RefreshCw size={13} /> Refresh</button>}
      >
        <div className="index-studio-catalog-controls">
          <label className="field index-studio-catalog-search">
            <span>Search Indexes</span>
            <div className="index-studio-search-input"><Search size={14} /><input className="input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Identifier, name, or description" /></div>
          </label>
          <label className="field">
            <span>Index type</span>
            <select className="select" value={indexType} onChange={(event) => setIndexType(event.target.value)}>
              <option value="">All types</option>
              {indexTypes.data?.results.map((item) => <option key={item.index_type} value={item.index_type}>{item.display_name || item.index_type}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Calculation</span>
            <select className="select" value={calculationMethod} onChange={(event) => setCalculationMethod(event.target.value)}>
              <option value="">All methods</option>
              <option value="formula">Formula</option>
              <option value="custom">Custom engine</option>
            </select>
          </label>
          <div className="index-studio-catalog-count"><span>Matches</span><strong>{catalog.data?.count ?? "—"}</strong></div>
        </div>
        <QueryMessage error={catalog.error || indexTypes.error} loading={catalog.isLoading || indexTypes.isLoading} message="Loading Index identities…" />
        {catalog.data && (catalog.data.results.length
          ? <IndexCatalogGrid rows={catalog.data.results} onOpen={(identifier) => navigate(`/index-studio/${encodeURIComponent(identifier)}`)} />
          : <EmptyState>No Indexes match the current filters.</EmptyState>)}
      </Panel>
    </div>
  );
}

function NewIndexView() {
  const navigate = useNavigate();
  const indexTypes = useIndexTypes();
  const [draft, setDraft] = useState<IndexStudioDraft>(() => restoreDraft());
  const [validatedFingerprint, setValidatedFingerprint] = useState("");
  const request = useMemo(() => draftRequest(draft), [draft]);
  const fingerprint = JSON.stringify(request);
  const unresolved = unresolvedReferences(draft.formula.formula, draft.bindings);
  const used = usedBindings(draft.formula.formula, draft.bindings);
  const resolvingSource = /\.__pending_\d+/.test(draft.formula.formula);
  const indexTypeOptions = indexTypes.data?.results ?? [];

  useEffect(() => {
    const nextDraft = forceFormulaAuthoringDraft(draft);
    window.localStorage.setItem(WORKFLOW_STORAGE_KEY, JSON.stringify(nextDraft));
  }, [draft]);

  const validation = useAsyncMutation<ValidationResponse, DraftRequest>({
    activityKey: ["index-studio", "validate"],
    mutationFn: async (variables, signal) => ValidationResponseSchema.parse(await coreApiPost<unknown>(
      "/workspace/index-studio/formulas/validate",
      variables,
      signal,
    )),
    onSuccess: () => setValidatedFingerprint(fingerprint),
  });
  const save = useAsyncMutation<SaveResponse, DraftRequest>({
    activityKey: ["index-studio", "save"],
    mutationFn: async (variables, signal) => SaveResponseSchema.parse(await coreApiPost<unknown>(
      "/workspace/index-studio/formulas/save",
      variables,
      signal,
    )),
    onSuccess: (result) => {
      window.localStorage.removeItem(WORKFLOW_STORAGE_KEY);
      navigate(`/index-studio/${encodeURIComponent(result.index.unique_identifier)}`);
    },
  });
  const readyToValidate = Boolean(
    draft.identity.unique_identifier.trim()
    && draft.identity.display_name.trim()
    && draft.identity.index_type.trim()
    && draft.formula.formula.trim()
    && used.length > 0
    && unresolved.length === 0,
  );
  const isValidated = validatedFingerprint === fingerprint && Boolean(validation.data);

  return (
    <div className="index-studio-page">
      <PageHeader
        eyebrow="Index Studio"
        title="Create Index"
        description="Define a stable market identity and, for formula Indexes, bind each formula reference to its exact source observable."
        actions={<button className="button ghost" type="button" onClick={() => navigate("/index-studio")}><ArrowLeft size={14} /> Catalog</button>}
      />
      <div className="index-studio-authoring-layout">
        <main className="index-studio-authoring-main">
          <Panel title="Index identity" note="This is the stable business record. Formula edits create immutable versions under it.">
            <div className="index-studio-form-stack">
              <div className="form-grid index-studio-field-row">
                <TextField label="Display name" value={draft.identity.display_name} onChange={(display_name) => patchIdentity(setDraft, { display_name })} placeholder="Mexico 2Y–5Y government curve spread" />
                <TextField label="Business identifier" value={draft.identity.unique_identifier} onChange={(unique_identifier) => patchIdentity(setDraft, { unique_identifier })} placeholder="MX_GOVT_2Y5Y" help="Stable and unique; this is not an internal UID." monospace />
              </div>
              <div className="form-grid index-studio-field-row">
                <label className="field">
                  <span>Index type</span>
                  <select
                    aria-label="Index type"
                    className="select"
                    value={draft.identity.index_type}
                    disabled={!indexTypeOptions.length && indexTypes.isLoading}
                    onChange={(event) => patchIdentity(setDraft, { index_type: event.target.value })}
                  >
                    <option value="">Choose an index type</option>
                    {indexTypeOptions.map((item) => <option key={item.index_type} value={item.index_type}>{indexTypeLabel(item)}</option>)}
                  </select>
                  <small>{indexTypes.isFetching && !indexTypeOptions.length ? "Refreshing available types in the background…" : "Used for catalog grouping and discovery."}</small>
                </label>
                <label className="field"><span>Display format</span><select className="select" value={draft.identity.value_format} onChange={(event) => patchIdentity(setDraft, { value_format: event.target.value as "decimal" | "percent" })}><option value="decimal">Decimal</option><option value="percent">Percent</option></select></label>
              </div>
              {indexTypes.error && !indexTypeOptions.length && <QueryMessage error={indexTypes.error} loading={false} />}
              <div className="form-grid index-studio-field-row index-studio-single-field-row">
                <TextField label="Value suffix" value={draft.identity.value_suffix} onChange={(value_suffix) => patchIdentity(setDraft, { value_suffix })} placeholder="Optional, for example bp" />
              </div>
              <label className="field"><span>Description</span><textarea className="textarea" value={draft.identity.description} onChange={(event) => patchIdentity(setDraft, { description: event.target.value })} placeholder="What this Index measures and how users should interpret it." /></label>
            </div>
          </Panel>

          <Panel title="Formula calculation" note="The expression is the source of truth. Every reference is bound to one Asset or Index, one MetaTable, and one observable.">
            <FormulaEditor
              value={draft.formula.formula}
              bindings={draft.bindings}
              onChange={(formula) => setDraft((current) => forceFormulaAuthoringDraft({ ...current, formula: { ...current.formula, formula } }))}
              onBindingsChange={(bindings) => setDraft((current) => forceFormulaAuthoringDraft({ ...current, bindings }))}
            />
            <div className="form-grid index-studio-policy-grid">
              <label className="field"><span>Formula starts at</span><input className="input" type="datetime-local" value={draft.formula.valid_from} onChange={(event) => patchFormula(setDraft, { valid_from: event.target.value })} /><small>Inclusive effective timestamp for this version.</small></label>
              <label className="field"><span>Timestamp alignment</span><select className="select" value={draft.formula.alignment_policy} onChange={(event) => patchFormula(setDraft, { alignment_policy: event.target.value as "exact" | "asof" })}><option value="exact">Exact timestamps</option><option value="asof">Latest known value</option></select><small>Exact requires every source at the same timestamp. Latest known permits bounded staleness.</small></label>
              {draft.formula.alignment_policy === "asof" && <label className="field"><span>Maximum staleness (seconds)</span><input className="input" type="number" min={0} value={draft.formula.max_staleness_seconds} onChange={(event) => patchFormula(setDraft, { max_staleness_seconds: Number(event.target.value) })} /></label>}
              <label className="field"><span>Missing observations</span><select className="select" value={draft.formula.missing_data_policy} onChange={(event) => patchFormula(setDraft, { missing_data_policy: event.target.value as "drop" | "fail" })}><option value="drop">Drop incomplete timestamps</option><option value="fail">Fail calculation</option></select></label>
            </div>
          </Panel>

          <CollapsiblePanel title="Metadata" note="Optional structured metadata for downstream discovery.">
            <JsonField value={draft.identity.metadata_json} onChange={(metadata_json) => patchIdentity(setDraft, { metadata_json })} />
          </CollapsiblePanel>
        </main>

        <aside className="panel command-center-theme-surface index-studio-review">
          <div className="index-studio-review-heading"><span>Review</span><strong>{isValidated ? "Validated" : "Draft"}</strong></div>
          <ReviewRow label="Identifier" value={draft.identity.unique_identifier || "Not set"} monospace />
          <ReviewRow label="Type" value={selectedIndexTypeLabel(indexTypeOptions, draft.identity.index_type)} />
          <ReviewRow label="Method" value="Formula" />
          <ReviewRow label="Bound sources" value={String(used.length)} />
          <ReviewRow label="Alignment" value={draft.formula.alignment_policy === "exact" ? "Exact timestamps" : `Latest known · ${draft.formula.max_staleness_seconds}s`} />
          <ReviewRow
            label="Formula"
            value={resolvingSource ? "Resolving selected source data…" : validation.data?.canonical_formula || draft.formula.formula || "Not set"}
            monospace={!resolvingSource}
          />
          {unresolved.length > 0 && <div className="error-box">{unresolved.length} pasted reference{unresolved.length === 1 ? " is" : "s are"} not bound to source data.</div>}
          {validation.error && <div className="error-box">{validation.error.message}</div>}
          {save.error && <div className="error-box">{save.error.message}</div>}
          {isValidated && <div className="index-studio-valid-message"><CheckCircle2 size={14} /> Core contract valid</div>}
          <div className="index-studio-review-actions">
            <button className="button ghost" type="button" disabled={!readyToValidate || validation.isPending || save.isPending} onClick={() => validation.mutate(request)}>{validation.isPending ? <LoaderCircle className="spin" size={14} /> : <CheckCircle2 size={14} />} Validate</button>
            <button className="button" type="button" disabled={!isValidated || save.isPending} onClick={() => save.mutate(request)}>{save.isPending ? <LoaderCircle className="spin" size={14} /> : <Save size={14} />} Save draft</button>
          </div>
          <small>Saving a changed formula creates the next immutable version. An identical definition reuses its existing hash.</small>
        </aside>
      </div>
    </div>
  );
}

function IndexDetailView() {
  const { identifier = "" } = useParams();
  const navigate = useNavigate();
  const detail = useAsyncResource({
    key: ["index-studio", "detail", identifier],
    staleTime: 30_000,
    loader: async (signal) => IndexDetailSchema.parse(await coreApiGet<unknown>(`/workspace/index-studio/indexes/${encodeURIComponent(identifier)}`, {}, signal)),
  });
  const [selectedUid, setSelectedUid] = useState("");
  const resolvedSelectedUid = selectedUid || detail.data?.active_formula?.uid || detail.data?.formulas[0]?.uid || "";
  const selectedIsActive = resolvedSelectedUid !== "" && resolvedSelectedUid === detail.data?.active_formula?.uid;
  const formulaResource = useAsyncResource({
    key: ["index-studio", "formula", identifier, resolvedSelectedUid],
    enabled: Boolean(identifier && resolvedSelectedUid && !selectedIsActive),
    staleTime: 60_000,
    loader: async (signal) => FormulaDetailSchema.parse(await coreApiGet<unknown>(
      `/workspace/index-studio/indexes/${encodeURIComponent(identifier)}/formulas/${resolvedSelectedUid}`,
      {},
      signal,
    )),
  });
  const selectedFormula = selectedIsActive ? detail.data?.active_formula : formulaResource.data;

  const lifecycle = useAsyncMutation({
    activityKey: ["index-studio", "lifecycle", identifier],
    mutationFn: async ({ action, uid }: { action: "activate" | "retire"; uid: string }, signal) => LifecycleResponseSchema.parse(await coreApiPost<unknown>(
      `/workspace/index-studio/indexes/${encodeURIComponent(identifier)}/formulas/${uid}/${action}`,
      action === "retire" ? { valid_to: null } : {},
      signal,
    )),
    onSuccess: () => { void detail.refetch(); },
  });

  const duplicate = () => {
    if (!detail.data) return;
    const next = draftFromDetail(detail.data, selectedFormula || undefined);
    window.localStorage.setItem(WORKFLOW_STORAGE_KEY, JSON.stringify(next));
    navigate("/index-studio/new");
  };

  if (detail.isLoading) return <div className="index-studio-page"><EmptyState>Loading Index identity…</EmptyState></div>;
  if (detail.error) return <div className="index-studio-page"><QueryMessage error={detail.error} /></div>;
  if (!detail.data) return null;
  const data = detail.data;

  return (
    <div className="index-studio-page">
      <PageHeader
        eyebrow="Index Studio"
        title={data.index.display_name}
        description={data.index.description || data.index.unique_identifier}
        actions={<div className="button-row"><button className="button ghost" type="button" onClick={() => navigate("/index-studio")}><ArrowLeft size={14} /> Catalog</button>{data.index.calculation_method === "formula" && <button className="button" type="button" onClick={duplicate}><CopyPlus size={14} /> New formula version</button>}</div>}
      />
      <KpiGrid values={{ identifier: data.index.unique_identifier, type: data.index.index_type, calculation: data.index.calculation_method, format: data.index.value_suffix || data.index.value_format }} />

      {data.index.calculation_method === "custom" ? (
        <Panel title="Custom calculation" note="The value producer is owned outside the formula engine."><div className="index-studio-custom-note">This Index has no formula versions. Its identity is ready for its project-owned calculation workflow.</div></Panel>
      ) : data.formulas.length === 0 ? (
        <EmptyState>No formula versions have been saved for this Index.</EmptyState>
      ) : (
        <>
          <Panel title="Formula versions" note="Each version is immutable. Activate a draft to make it effective; retiring closes its validity interval.">
            <div className="index-studio-version-strip">
              {data.formulas.map((formula) => (
                  <button key={formula.uid} type="button" data-active={resolvedSelectedUid === formula.uid} onClick={() => setSelectedUid(formula.uid)}>
                  <span>Version {formula.version}</span><strong data-status={formula.status}>{formula.status}</strong><small>{formatDateTime(formula.valid_from)} · {formula.input_count} sources</small>
                </button>
              ))}
            </div>
          </Panel>
          <QueryMessage error={formulaResource.error || lifecycle.error} loading={!selectedFormula && formulaResource.isFetching} message="Loading formula version…" />
          {selectedFormula && <FormulaVersionView identifier={identifier} formula={selectedFormula} pending={lifecycle.isPending} onAction={(action) => lifecycle.mutate({ action, uid: selectedFormula.uid })} />}
        </>
      )}
    </div>
  );
}

function FormulaVersionView({ identifier, formula, pending, onAction }: { identifier: string; formula: FormulaDetail; pending: boolean; onAction: (action: "activate" | "retire") => void }) {
  const bindings = useMemo(() => formula.inputs.map(bindingFromInput), [formula.inputs]);
  const [previewStart, setPreviewStart] = useState(() => localDateMonthsAgo(12));
  const [previewEnd, setPreviewEnd] = useState(() => localDateTime(new Date()));
  const preview = useAsyncMutation<PreviewResponse, { start: string; end: string }>({
    activityKey: ["index-studio", "preview", identifier, formula.uid],
    mutationFn: async (variables, signal) => PreviewResponseSchema.parse(await coreApiPost<unknown>(
      `/workspace/index-studio/indexes/${encodeURIComponent(identifier)}/formulas/${formula.uid}/preview`,
      { start: new Date(variables.start).toISOString(), end: new Date(variables.end).toISOString() },
      signal,
    )),
  });
  const inputFrame = formulaInputsFrame(formula);

  return (
    <div className="index-studio-results">
      <Panel
        title={`Formula version ${formula.version}`}
        note={`${formula.status} · effective ${formatDateTime(formula.valid_from)}`}
        actions={<div className="button-row">{formula.status === "draft" && <button className="button" type="button" disabled={pending} onClick={() => onAction("activate")}><Play size={14} /> Activate</button>}{formula.status === "active" && <button className="button danger" type="button" disabled={pending} onClick={() => onAction("retire")}><StopCircle size={14} /> Retire</button>}</div>}
      >
        <FormulaEditor value={formula.formula} bindings={bindings} onChange={() => undefined} onBindingsChange={() => undefined} readOnly />
        <div className="index-studio-methodology-summary">
          <ReviewRow label="Alignment" value={formula.alignment_policy} />
          <ReviewRow label="Missing data" value={formula.missing_data_policy} />
          <ReviewRow label="Sources" value={String(formula.input_count)} />
          <ReviewRow label="Definition hash" value={formula.definition_hash} monospace />
        </div>
      </Panel>

      <Panel title="Historical preview" note="Explicit, bounded calculation from the source MetaTables pinned by this saved formula.">
        <div className="form-grid index-studio-preview-controls">
          <label className="field"><span>Start</span><input className="input" type="datetime-local" value={previewStart} onChange={(event) => setPreviewStart(event.target.value)} /></label>
          <label className="field"><span>End</span><input className="input" type="datetime-local" value={previewEnd} onChange={(event) => setPreviewEnd(event.target.value)} /></label>
          <button className="button" type="button" disabled={preview.isPending} onClick={() => preview.mutate({ start: previewStart, end: previewEnd })}>{preview.isPending ? <LoaderCircle className="spin" size={14} /> : <Play size={14} />} Calculate preview</button>
        </div>
        {preview.error && <div className="error-box">{preview.error.message}</div>}
        {preview.data ? <TimeSeriesChart rows={preview.data.values.rows} timeKey="time_index" valueKey="value" height={340} /> : <div className="empty">Choose a bounded window and calculate when you need history.</div>}
      </Panel>

      <CollapsiblePanel title="Source bindings" note="The exact Asset or Index, MetaTable, and observable used by this version." badge={`${formula.inputs.length} sources`}>
        <FrameGrid frame={inputFrame} filename={`${identifier}-formula-sources.csv`} height={260} />
      </CollapsiblePanel>
    </div>
  );
}

function useIndexTypes() {
  const [persisted] = useState(readPersistedIndexTypes);
  const resource = useAsyncResource({
    key: ["index-studio", "index-types"],
    staleTime: 30 * 60_000,
    loader: async (signal) => {
      const response = IndexTypeListSchema.parse(await coreApiGet<unknown>("/workspace/index-studio/index-types", {}, signal));
      persistIndexTypes(response);
      return response;
    },
  });
  const registryRefreshing = resource.data?.refreshing;
  const refreshIndexTypes = resource.refetch;
  useEffect(() => {
    if (!registryRefreshing) return;
    const timer = window.setTimeout(() => {
      void refreshIndexTypes().catch(() => undefined);
    }, 20_000);
    return () => window.clearTimeout(timer);
  }, [refreshIndexTypes, registryRefreshing]);
  const data = resource.data ?? persisted;
  return {
    ...resource,
    data,
    error: data ? null : resource.error,
    isLoading: resource.isLoading && !data,
  };
}

function readPersistedIndexTypes(): IndexTypeList | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(INDEX_TYPES_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { storedAt?: unknown; data?: unknown };
    if (
      typeof parsed.storedAt !== "number"
      || Date.now() - parsed.storedAt > INDEX_TYPES_STORAGE_TTL
    ) return undefined;
    const result = IndexTypeListSchema.safeParse(parsed.data);
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

function persistIndexTypes(data: IndexTypeList): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      INDEX_TYPES_STORAGE_KEY,
      JSON.stringify({ storedAt: Date.now(), data }),
    );
  } catch {
    // The registry request remains authoritative when browser storage is unavailable.
  }
}

function TextField({ label, value, onChange, placeholder, help, monospace = false }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; help?: string; monospace?: boolean }) {
  return <label className="field"><span>{label}</span><input className="input" data-monospace={monospace} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />{help && <small>{help}</small>}</label>;
}

function JsonField({ value, onChange }: { value: Record<string, unknown>; onChange: (value: Record<string, unknown>) => void }) {
  const [text, setText] = useState(() => JSON.stringify(value, null, 2));
  const [error, setError] = useState("");
  return <label className="field"><span>Metadata JSON</span><textarea className="textarea code-textarea" value={text} onChange={(event) => { const next = event.target.value; setText(next); try { const parsed = JSON.parse(next || "{}"); onChange(parsed); setError(""); } catch { setError("Enter a valid JSON object."); } }} />{error && <small className="error-text">{error}</small>}</label>;
}

function ReviewRow({ label, value, monospace = false }: { label: string; value: string; monospace?: boolean }) {
  return <div className="index-studio-review-row"><span>{label}</span><strong data-monospace={monospace}>{value}</strong></div>;
}

function patchIdentity(setDraft: React.Dispatch<React.SetStateAction<IndexStudioDraft>>, patch: Partial<IndexStudioDraft["identity"]>) {
  setDraft((current) => forceFormulaAuthoringDraft({ ...current, identity: { ...current.identity, ...patch } }));
}

function patchFormula(setDraft: React.Dispatch<React.SetStateAction<IndexStudioDraft>>, patch: Partial<IndexStudioDraft["formula"]>) {
  setDraft((current) => forceFormulaAuthoringDraft({ ...current, formula: { ...current.formula, ...patch } }));
}

function restoreDraft(): IndexStudioDraft {
  try {
    const saved = window.localStorage.getItem(WORKFLOW_STORAGE_KEY);
    return saved ? forceFormulaAuthoringDraft(JSON.parse(saved)) : createDefaultDraft();
  } catch {
    return createDefaultDraft();
  }
}

function forceFormulaAuthoringDraft(value: Partial<IndexStudioDraft>): IndexStudioDraft {
  const base = createDefaultDraft();
  return {
    ...base,
    ...value,
    identity: {
      ...base.identity,
      ...value.identity,
      calculation_method: "formula",
    },
    formula: {
      ...base.formula,
      ...value.formula,
    },
    bindings: value.bindings ?? [],
  };
}

type IndexTypeOption = {
  index_type: string;
  display_name?: string | null;
};

function indexTypeLabel(item: IndexTypeOption) {
  return item.display_name?.trim() || item.index_type.split(/[_-]+/).filter(Boolean).map((part) => part[0]?.toUpperCase() + part.slice(1)).join(" ");
}

function selectedIndexTypeLabel(options: IndexTypeOption[], value: string) {
  if (!value) return "Not set";
  const option = options.find((item) => item.index_type === value);
  return option ? indexTypeLabel(option) : value;
}

function draftFromDetail(detail: IndexDetail, formula?: FormulaDetail): IndexStudioDraft {
  const draft = createDefaultDraft();
  return {
    ...draft,
    identity: {
      unique_identifier: detail.index.unique_identifier,
      display_name: detail.index.display_name,
      index_type: detail.index.index_type,
      calculation_method: detail.index.calculation_method,
      value_format: detail.index.value_format,
      value_suffix: detail.index.value_suffix || "",
      description: detail.index.description || "",
      metadata_json: detail.index.metadata_json || {},
    },
    formula: formula ? {
      valid_from: localDateTime(new Date()),
      formula: formula.formula,
      alignment_policy: formula.alignment_policy,
      max_staleness_seconds: Number(formula.alignment_parameters_json?.max_staleness_seconds ?? 86_400),
      missing_data_policy: formula.missing_data_policy,
      metadata_json: formula.metadata_json || {},
    } : draft.formula,
    bindings: formula?.inputs.map(bindingFromInput) || [],
  };
}

function formulaInputsFrame(formula: FormulaDetail): TabularFrame {
  const rows = formula.inputs.map((input) => ({ source_type: input.source_reference.type, source_identifier: input.source_reference.identifier, observable: input.observable, meta_table_uid: input.meta_table_uid }));
  return { status: "ready", columns: ["source_type", "source_identifier", "observable", "meta_table_uid"], rows };
}

function localDateTime(value: Date) {
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}

function localDateMonthsAgo(months: number) {
  const value = new Date();
  value.setMonth(value.getMonth() - months);
  return localDateTime(value);
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function useDebouncedValue<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value), delay); return () => window.clearTimeout(timer); }, [delay, value]);
  return settled;
}
