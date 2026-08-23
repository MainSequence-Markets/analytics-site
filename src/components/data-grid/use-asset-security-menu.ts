import type { CellClickedEvent } from "ag-grid-community";
import { useCallback } from "react";

import { useAssetActions } from "@/components/data-grid/asset-action-provider";
import type { AssetMenuCustomAction } from "@/components/data-grid/asset-security-context-menu";
import {
  assetIdentifierForCell,
  type AssetColumnBindings,
} from "@/components/data-grid/asset-security-action";

export type AssetMenuActionContext<RowData> = {
  assetIdentifier: string;
  field: string | undefined;
  value: unknown;
  row: RowData;
};

export type AssetMenuActionResolver<RowData> = (
  context: AssetMenuActionContext<RowData>,
) => readonly AssetMenuCustomAction[];

export function useAssetSecurityMenu<RowData = Record<string, unknown>>(
  bindings: AssetColumnBindings = {},
  resolveCustomActions?: AssetMenuActionResolver<RowData>,
) {
  const assetActions = useAssetActions();
  const openMenu = useCallback((event: CellClickedEvent<RowData>) => {
    const row = event.data && typeof event.data === "object"
      ? event.data as Record<string, unknown>
      : undefined;
    const assetIdentifier = assetIdentifierForCell(event.colDef.field, event.value, row, bindings);
    const browserEvent = event.event;
    if (!assetIdentifier || !(browserEvent instanceof MouseEvent)) return;
    const customActions = event.data && resolveCustomActions
      ? resolveCustomActions({
          assetIdentifier,
          field: event.colDef.field,
          value: event.value,
          row: event.data,
        })
      : [];
    const options = { customActions };

    const cell =
      browserEvent.target instanceof Element ? browserEvent.target.closest(".ag-cell") : null;
    if (cell) {
      assetActions.openFromElement(assetIdentifier, cell, options);
      return;
    }
    assetActions.openAtPoint(
      assetIdentifier,
      browserEvent.clientX,
      browserEvent.clientY,
      options,
    );
  }, [assetActions, bindings, resolveCustomActions]);

  return { openMenu };
}
