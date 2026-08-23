import { z } from "zod";

import { TabularFrameSchema } from "@/lib/api/types";

const JsonRecordSchema = z.record(z.string(), z.unknown());

export const IndexIdentitySchema = z.object({
  uid: z.string(),
  unique_identifier: z.string(),
  index_type: z.string(),
  display_name: z.string(),
  calculation_method: z.enum(["formula", "custom"]),
  value_format: z.enum(["decimal", "percent"]),
  value_suffix: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  metadata_json: JsonRecordSchema.nullable().optional(),
});

export const IndexCatalogSchema = z.object({
  count: z.number(),
  limit: z.number(),
  offset: z.number(),
  results: z.array(IndexIdentitySchema),
});

export const IndexTypeListSchema = z.object({
  results: z.array(z.object({
    index_type: z.string(),
    display_name: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
  })),
  refreshing: z.boolean().optional().default(false),
});

export const FormulaInputSchema = z.object({
  source_reference: z.object({
    type: z.enum(["asset", "index"]),
    identifier: z.string(),
  }),
  meta_table_uid: z.string(),
  observable: z.string(),
});

export const FormulaSummarySchema = z.object({
  uid: z.string(),
  index_uid: z.string(),
  version: z.number(),
  status: z.enum(["draft", "active", "retired"]),
  valid_from: z.string(),
  valid_to: z.string().nullable().optional(),
  formula: z.string(),
  alignment_policy: z.enum(["exact", "asof"]),
  missing_data_policy: z.enum(["drop", "fail"]),
  definition_hash: z.string(),
  input_count: z.number(),
});

export const FormulaDetailSchema = FormulaSummarySchema.extend({
  alignment_parameters_json: JsonRecordSchema.nullable().optional(),
  metadata_json: JsonRecordSchema.nullable().optional(),
  inputs: z.array(FormulaInputSchema),
});

export const IndexDetailSchema = z.object({
  index: IndexIdentitySchema,
  formulas: z.array(FormulaSummarySchema),
  active_formula: FormulaDetailSchema.nullable().optional(),
});

export const FormulaSourceSearchSchema = z.object({
  results: z.array(z.object({
    uid: z.string(),
    identifier: z.string(),
    label: z.string(),
    kind: z.enum(["asset", "index"]),
    type_code: z.string().nullable().optional(),
  })),
});

export const FormulaObservablesSchema = z.object({
  source: FormulaSourceSearchSchema.shape.results.element,
  results: z.array(z.object({
    meta_table_uid: z.string(),
    table_identifier: z.string(),
    table_label: z.string(),
    observable: z.string(),
    data_type: z.string(),
    reference_expression: z.string(),
  })),
});

export const CoreFormulaDefinitionSchema = z.object({
  uid: z.string().nullable().optional(),
  index_uid: z.string().nullable().optional(),
  version: z.number().nullable().optional(),
  status: z.enum(["draft", "active", "retired"]),
  valid_from: z.string(),
  valid_to: z.string().nullable().optional(),
  formula: z.string(),
  alignment_policy: z.enum(["exact", "asof"]),
  alignment_parameters_json: JsonRecordSchema.nullable().optional(),
  missing_data_policy: z.enum(["drop", "fail"]),
  definition_hash: z.string().nullable().optional(),
  metadata_json: JsonRecordSchema.nullable().optional(),
});

export const ValidationResponseSchema = z.object({
  status: z.literal("valid"),
  canonical_formula: z.string().nullable().optional(),
  definition_hash: z.string().nullable().optional(),
  definition: CoreFormulaDefinitionSchema.nullable().optional(),
  inputs: z.array(FormulaInputSchema),
});

export const SaveResponseSchema = z.object({
  status: z.literal("saved"),
  index: IndexIdentitySchema,
  definition: CoreFormulaDefinitionSchema.nullable().optional(),
  inputs: z.array(FormulaInputSchema),
  reused_existing_definition: z.boolean(),
});

export const LifecycleResponseSchema = z.object({
  status: z.enum(["active", "retired"]),
  index: IndexIdentitySchema,
  definition: CoreFormulaDefinitionSchema,
});

export const PreviewResponseSchema = z.object({
  status: z.literal("ready"),
  index_identifier: z.string(),
  definition_uid: z.string(),
  values: TabularFrameSchema,
});

export type IndexIdentity = z.infer<typeof IndexIdentitySchema>;
export type IndexCatalog = z.infer<typeof IndexCatalogSchema>;
export type IndexTypeList = z.infer<typeof IndexTypeListSchema>;
export type IndexDetail = z.infer<typeof IndexDetailSchema>;
export type FormulaSummary = z.infer<typeof FormulaSummarySchema>;
export type FormulaDetail = z.infer<typeof FormulaDetailSchema>;
export type FormulaInput = z.infer<typeof FormulaInputSchema>;
export type FormulaSourceSearch = z.infer<typeof FormulaSourceSearchSchema>;
export type FormulaSourceOption = z.infer<typeof FormulaSourceSearchSchema>["results"][number];
export type FormulaObservableOption = z.infer<typeof FormulaObservablesSchema>["results"][number];
export type ValidationResponse = z.infer<typeof ValidationResponseSchema>;
export type SaveResponse = z.infer<typeof SaveResponseSchema>;
export type PreviewResponse = z.infer<typeof PreviewResponseSchema>;

export type FormulaBinding = FormulaInput & {
  expression: string;
  source_uid: string;
  source_label: string;
  table_label: string;
};

export type IndexStudioDraft = {
  identity: {
    unique_identifier: string;
    display_name: string;
    index_type: string;
    calculation_method: "formula" | "custom";
    value_format: "decimal" | "percent";
    value_suffix: string;
    description: string;
    metadata_json: Record<string, unknown>;
  };
  formula: {
    valid_from: string;
    formula: string;
    alignment_policy: "exact" | "asof";
    max_staleness_seconds: number;
    missing_data_policy: "drop" | "fail";
    metadata_json: Record<string, unknown>;
  };
  bindings: FormulaBinding[];
};

export type DraftRequest = ReturnType<typeof draftRequest>;

export function createDefaultDraft(): IndexStudioDraft {
  return {
    identity: {
      unique_identifier: "",
      display_name: "",
      index_type: "",
      calculation_method: "formula",
      value_format: "decimal",
      value_suffix: "",
      description: "",
      metadata_json: {},
    },
    formula: {
      valid_from: toLocalDateTime(new Date()),
      formula: "",
      alignment_policy: "exact",
      max_staleness_seconds: 86_400,
      missing_data_policy: "drop",
      metadata_json: {},
    },
    bindings: [],
  };
}

export function draftRequest(draft: IndexStudioDraft) {
  const custom = draft.identity.calculation_method === "custom";
  return {
    identity: {
      ...draft.identity,
      unique_identifier: draft.identity.unique_identifier.trim(),
      display_name: draft.identity.display_name.trim(),
      index_type: draft.identity.index_type.trim(),
      value_suffix: draft.identity.value_suffix.trim() || null,
      description: draft.identity.description.trim() || null,
      metadata_json: emptyToNull(draft.identity.metadata_json),
    },
    formula: custom ? null : {
      valid_from: new Date(draft.formula.valid_from).toISOString(),
      valid_to: null,
      formula: draft.formula.formula.trim(),
      alignment_policy: draft.formula.alignment_policy,
      alignment_parameters_json: draft.formula.alignment_policy === "asof"
        ? { max_staleness_seconds: Number(draft.formula.max_staleness_seconds) }
        : null,
      missing_data_policy: draft.formula.missing_data_policy,
      metadata_json: emptyToNull(draft.formula.metadata_json),
    },
    inputs: custom ? [] : usedBindings(draft.formula.formula, draft.bindings).map((binding) => ({
      source_reference: binding.source_reference,
      meta_table_uid: binding.meta_table_uid,
      observable: binding.observable,
    })),
  };
}

export function usedBindings(formula: string, bindings: FormulaBinding[]) {
  return bindings.filter((binding, index) => (
    formula.includes(binding.expression)
    && bindings.findIndex((candidate) => candidate.expression === binding.expression) === index
  ));
}

export function unresolvedReferences(formula: string, bindings: FormulaBinding[]) {
  const expressions = new Set(bindings.map((binding) => binding.expression));
  return [...formula.matchAll(/(?:asset|index)\["(?:\\.|[^"\\])*"\]\.[A-Za-z_][A-Za-z0-9_]*/g)]
    .map((match) => match[0])
    .filter((reference) => !/\.__pending_\d+$/.test(reference))
    .filter((reference) => !expressions.has(reference));
}

export function bindingFromObservable(
  source: FormulaSourceOption,
  observable: FormulaObservableOption,
): FormulaBinding {
  return {
    expression: observable.reference_expression,
    source_uid: source.uid,
    source_label: source.label,
    table_label: observable.table_label,
    source_reference: { type: source.kind, identifier: source.identifier },
    meta_table_uid: observable.meta_table_uid,
    observable: observable.observable,
  };
}

export function bindingFromInput(input: FormulaInput): FormulaBinding {
  const expression = `${input.source_reference.type}[${JSON.stringify(input.source_reference.identifier)}].${input.observable}`;
  return {
    ...input,
    expression,
    source_uid: "",
    source_label: input.source_reference.identifier,
    table_label: input.meta_table_uid,
  };
}

function emptyToNull(value: Record<string, unknown>) {
  return Object.keys(value).length ? value : null;
}

function toLocalDateTime(value: Date) {
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}
