export const ASSET_IDENTIFIER_FIELD = "asset_identifier";
export type AssetColumnBindings = Readonly<Record<string, string>>;

export function isAssetIdentifierField(field: string | undefined): boolean {
  const normalized = field?.trim();
  if (!normalized) return false;
  const snakeCase = normalized
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replaceAll("-", "_")
    .toLowerCase();
  return snakeCase === ASSET_IDENTIFIER_FIELD || snakeCase.endsWith("_asset_identifier");
}

export function assetIdentifierForCell(
  field: string | undefined,
  value: unknown,
  row: Record<string, unknown> | undefined,
  bindings: AssetColumnBindings = {},
): string | null {
  const normalizedField = field?.trim();
  if (!normalizedField) return null;
  const identifierField = bindings[normalizedField];
  const candidate = identifierField
    ? row?.[identifierField]
    : isAssetIdentifierField(normalizedField)
      ? value
      : null;
  return normalizedAssetIdentifier(candidate);
}

export function singleSecurityHref(assetIdentifier: unknown): string | null {
  const identifier = normalizedAssetIdentifier(assetIdentifier) ?? "";
  if (!identifier) return null;

  const query = new URLSearchParams({ asset_identifier: identifier });
  return `/single-security?${query.toString()}`;
}

function normalizedAssetIdentifier(value: unknown): string | null {
  const identifier = typeof value === "string" ? value.trim() : "";
  return identifier || null;
}
