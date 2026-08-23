import {
  AllCommunityModule,
  ModuleRegistry,
  type ColDef,
  type ValueFormatterParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { Download, ExternalLink } from "lucide-react";
import { useMemo } from "react";

import {
  isAssetIdentifierField,
  type AssetColumnBindings,
} from "@/components/data-grid/asset-security-action";
import { useAssetSecurityMenu } from "@/components/data-grid/use-asset-security-menu";
import { useCommandCenterGridTheme } from "@/components/data-grid/use-command-center-grid-theme";
import type { TabularFrame } from "@/lib/api/types";
import { postToParent } from "@/lib/embed/bridge";
import { downloadFrame } from "@/lib/frames/utils";
import { useSessionStore } from "@/stores/session-store";

ModuleRegistry.registerModules([AllCommunityModule]);

export function FrameGrid({
  frame,
  filename = "data.csv",
  height = 520,
  columnLabels,
  columnHelp,
  valueLabels,
  valueHelp,
  assetColumnBindings = {},
}: {
  frame?: TabularFrame | null;
  filename?: string;
  height?: number;
  columnLabels?: Record<string, string>;
  columnHelp?: Record<string, string>;
  valueLabels?: Record<string, Record<string, string>>;
  valueHelp?: Record<string, Record<string, string>>;
  assetColumnBindings?: AssetColumnBindings;
}) {
  const { theme: gridTheme, headerHeight, rowHeight } = useCommandCenterGridTheme();
  const assetSecurityMenu = useAssetSecurityMenu(assetColumnBindings);
  const columnDefs = useMemo<ColDef[]>(
    () =>
      (frame?.columns ?? []).map((field) => {
        const metadata = frame?.fields?.find((item) => item.key === field);
        const metadataLabel = typeof metadata?.label === "string" ? metadata.label : undefined;
        const metadataDescription =
          typeof metadata?.description === "string" ? metadata.description : undefined;
        return {
          field,
          headerName:
            columnLabels?.[field] ??
            metadataLabel ??
            field.replaceAll("_", " ").replace(/\b\w/g, (value) => value.toUpperCase()),
          headerTooltip: columnHelp?.[field] ?? metadataDescription,
          minWidth: 130,
          flex: field.includes("message") || field.includes("reason") ? 2 : 1,
          sortable: true,
          filter:
            metadata?.type === "number" || metadata?.type === "integer"
              ? "agNumberColumnFilter"
              : metadata?.type === "date" || metadata?.type === "datetime"
                ? "agDateColumnFilter"
                : "agTextColumnFilter",
          resizable: true,
          valueFormatter: (params: ValueFormatterParams) =>
            formatCell(params, valueLabels?.[field]),
          tooltipValueGetter: (params) => {
            const tooltip = formatTooltip(
              params.value,
              valueLabels?.[field],
              valueHelp?.[field],
            );
            if (!(isAssetIdentifierField(field) || assetColumnBindings[field]) || params.value == null || params.value === "") {
              return tooltip;
            }
            const actionHint = "Click for security analysis, history, or change.";
            return tooltip ? `${tooltip}\n${actionHint}` : actionHint;
          },
          cellRenderer: field.toLowerCase().includes("url") ? UrlCell : undefined,
          cellClass: isAssetIdentifierField(field) || assetColumnBindings[field] ? "asset-identifier-cell" : undefined,
        };
      }),
    [assetColumnBindings, columnHelp, columnLabels, frame, valueHelp, valueLabels],
  );
  if (!frame || !frame.rows.length) return <div className="empty">No rows for this selection.</div>;
  return (
    <>
      <div className="panel-header">
        <span className="panel-note">{frame.rows.length.toLocaleString()} rows</span>
        <button className="button secondary" onClick={() => downloadFrame(frame, filename)}>
          <Download size={14} /> CSV
        </button>
      </div>
      <div className="grid-wrap" style={{ height }}>
        <AgGridReact
          theme={gridTheme}
          rowData={frame.rows}
          columnDefs={columnDefs}
          defaultColDef={{ suppressHeaderMenuButton: false }}
          animateRows={false}
          headerHeight={headerHeight}
          rowHeight={rowHeight}
          rowBuffer={12}
          tooltipShowDelay={250}
          onCellClicked={assetSecurityMenu.openMenu}
        />
      </div>
    </>
  );
}

function UrlCell({ value }: { value?: unknown }) {
  const parentOrigin = useSessionStore((state) => state.parentOrigin);
  const url = typeof value === "string" ? value : "";
  if (!url) return null;
  return (
    <button
      className="button ghost"
      onClick={() => {
        if (parentOrigin) postToParent("open-external", { url });
        else window.open(url, "_blank", "noopener,noreferrer");
      }}
    >
      <ExternalLink size={13} /> Open source
    </button>
  );
}

function formatCell(
  params: ValueFormatterParams,
  labels?: Record<string, string>,
): string {
  const value = params.value;
  if (value == null) return "";
  const label = labels?.[String(value)];
  if (label) return label;
  if (typeof value === "number") return new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(value);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatTooltip(
  value: unknown,
  labels?: Record<string, string>,
  help?: Record<string, string>,
): string | undefined {
  if (value == null || value === "") return undefined;
  const code = String(value);
  const label = labels?.[code];
  const meaning = help?.[code];
  if (!label && !meaning) return undefined;
  const identity = label && label !== code ? `${label} (${code})` : code;
  return meaning ? `${identity}\n${meaning}` : identity;
}
