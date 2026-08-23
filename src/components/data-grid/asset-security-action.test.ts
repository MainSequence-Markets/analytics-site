import { describe, expect, it } from "vitest";

import {
  assetIdentifierForCell,
  isAssetIdentifierField,
  singleSecurityHref,
} from "@/components/data-grid/asset-security-action";

describe("asset security grid action", () => {
  it("recognizes canonical and explicitly related asset identifier columns", () => {
    expect(isAssetIdentifierField("asset_identifier")).toBe(true);
    expect(isAssetIdentifierField(" ASSET_IDENTIFIER ")).toBe(true);
    expect(isAssetIdentifierField("lower_curve_asset_identifier")).toBe(true);
    expect(isAssetIdentifierField("referenceAssetIdentifier")).toBe(true);
    expect(isAssetIdentifierField("unique_identifier")).toBe(false);
    expect(isAssetIdentifierField("asset_name")).toBe(false);
  });

  it("resolves display columns through explicit asset bindings", () => {
    const row = { referenceMBond: "M 31", referenceMBondIdentifier: "M_BONOS_310529" };
    expect(assetIdentifierForCell(
      "referenceMBond",
      row.referenceMBond,
      row,
      { referenceMBond: "referenceMBondIdentifier" },
    )).toBe("M_BONOS_310529");
    expect(assetIdentifierForCell("portfolio_identifier", "P1", row)).toBeNull();
  });

  it("builds an encoded single-security navigation contract", () => {
    expect(singleSecurityHref("  BI_CETES 26/+  ")).toBe(
      "/single-security?asset_identifier=BI_CETES+26%2F%2B",
    );
  });

  it("does not create an action for an empty or non-string value", () => {
    expect(singleSecurityHref("   ")).toBeNull();
    expect(singleSecurityHref(42)).toBeNull();
  });
});
