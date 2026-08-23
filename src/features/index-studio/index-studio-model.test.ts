import { describe, expect, it } from "vitest";

import {
  bindingFromObservable,
  createDefaultDraft,
  draftRequest,
  unresolvedReferences,
} from "./index-studio-model";

describe("Index Studio formula model", () => {
  it("starts as a blank general Formula Index without invented legs or templates", () => {
    const draft = createDefaultDraft();

    expect(draft.identity).toMatchObject({
      unique_identifier: "",
      index_type: "",
      calculation_method: "formula",
      value_format: "decimal",
    });
    expect(draft.formula.formula).toBe("");
    expect(draft.bindings).toEqual([]);
    expect(draft).not.toHaveProperty("legs");
  });

  it("serializes canonical source bindings independently of visual token metadata", () => {
    const draft = createDefaultDraft();
    draft.identity = {
      ...draft.identity,
      unique_identifier: "MX_GOVT_2Y5Y",
      display_name: "Mexico government 2Y–5Y spread",
      index_type: "interest_rate",
    };
    const short = bindingFromObservable(
      { uid: "11111111-1111-1111-1111-111111111111", identifier: "M_2Y", label: "M 2Y", kind: "asset", type_code: "bond" },
      { meta_table_uid: "22222222-2222-2222-2222-222222222222", table_identifier: "bond_yields", table_label: "Bond yields", observable: "yield", data_type: "float64", reference_expression: 'asset["M_2Y"].yield' },
    );
    const long = bindingFromObservable(
      { uid: "33333333-3333-3333-3333-333333333333", identifier: "M_5Y", label: "M 5Y", kind: "asset", type_code: "bond" },
      { meta_table_uid: "22222222-2222-2222-2222-222222222222", table_identifier: "bond_yields", table_label: "Bond yields", observable: "yield", data_type: "float64", reference_expression: 'asset["M_5Y"].yield' },
    );
    draft.bindings = [short, long];
    draft.formula.formula = `${long.expression} - ${short.expression}`;

    const request = draftRequest(draft);
    expect(request.formula?.formula).toBe('asset["M_5Y"].yield - asset["M_2Y"].yield');
    expect(request.inputs).toEqual([
      { source_reference: { type: "asset", identifier: "M_2Y" }, meta_table_uid: short.meta_table_uid, observable: "yield" },
      { source_reference: { type: "asset", identifier: "M_5Y" }, meta_table_uid: long.meta_table_uid, observable: "yield" },
    ]);
  });

  it("flags pasted references that have no exact source binding", () => {
    expect(unresolvedReferences('asset["M_2Y"].yield - 0.01', [])).toEqual(['asset["M_2Y"].yield']);
  });

  it("does not report a background source resolution token as a pasted reference", () => {
    expect(unresolvedReferences('asset["M_BONOS_280302"].__pending_1 + 0.01', [])).toEqual([]);
  });

  it("removes every formula field for a custom engine identity", () => {
    const draft = createDefaultDraft();
    draft.identity.calculation_method = "custom";
    draft.identity.unique_identifier = "CUSTOM_INDEX";
    draft.identity.display_name = "Custom Index";
    draft.identity.index_type = "custom";
    draft.formula.formula = "1 + 1";

    expect(draftRequest(draft)).toMatchObject({ formula: null, inputs: [] });
  });
});
