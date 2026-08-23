import {
  AllCommunityModule,
  ModuleRegistry,
  type ColDef,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { BriefcaseBusiness } from "lucide-react";
import { useMemo } from "react";

import { useCommandCenterGridTheme } from "@/components/data-grid/use-command-center-grid-theme";
import { QuickAnalyticsDialog } from "@/components/quick-analytics/quick-analytics-dialog";

import type { PortfolioHolding } from "./model";

ModuleRegistry.registerModules([AllCommunityModule]);

export function PortfolioHoldersDialog({
  assetIdentifier,
  holdings,
  requestedAssetCount,
  matchedAssetCount,
  portfolioCount,
  onClose,
}: {
  assetIdentifier?: string;
  holdings: PortfolioHolding[];
  requestedAssetCount?: number;
  matchedAssetCount?: number;
  portfolioCount?: number;
  onClose: () => void;
}) {
  const { theme, headerHeight, rowHeight } = useCommandCenterGridTheme();
  const columns = useMemo<ColDef<PortfolioHolding>[]>(() => [
    ...(!assetIdentifier ? [{
      field: "assetIdentifier",
      headerName: "Security",
      minWidth: 210,
      flex: 1.35,
      filter: "agTextColumnFilter",
    } satisfies ColDef<PortfolioHolding>] : []),
    {
      field: "portfolioIdentifier",
      headerName: "Portfolio",
      minWidth: 220,
      flex: 1.4,
      filter: "agTextColumnFilter",
    },
    {
      field: "weight",
      headerName: "Portfolio Weight",
      width: 145,
      type: "numericColumn",
      valueFormatter: ({ value }) => formatWeight(Number(value)),
    },
    {
      field: "side",
      headerName: "Side",
      width: 100,
      valueFormatter: ({ value }) => value === "short" ? "Short" : "Long",
    },
    {
      field: "weightsAt",
      headerName: "Weights As Of",
      minWidth: 170,
      valueFormatter: ({ value }) => formatDateTime(String(value ?? "")),
    },
    {
      colId: "groups",
      headerName: "Portfolio Groups",
      minWidth: 220,
      flex: 1.2,
      valueGetter: ({ data }) => data?.groups.map((group) => group.displayName).join(", ") || "Ungrouped",
    },
  ], [assetIdentifier]);
  const height = Math.min(520, headerHeight + holdings.length * rowHeight + 2);
  const resolvedPortfolioCount = portfolioCount ?? new Set(
    holdings.map((holding) => holding.portfolioUid),
  ).size;
  const resolvedMatchedAssetCount = matchedAssetCount ?? new Set(
    holdings.map((holding) => holding.assetUid),
  ).size;
  const resolvedRequestedAssetCount = requestedAssetCount ?? resolvedMatchedAssetCount;

  return (
    <QuickAnalyticsDialog
      open
      ariaLabel={assetIdentifier ? `Portfolio holders for ${assetIdentifier}` : "Portfolio holder positions"}
      size="wide"
      onClose={onClose}
    >
      <section className="portfolio-holders-dialog">
        <header className="portfolio-holders-dialog-header">
          <span><BriefcaseBusiness size={15} /> Current portfolio positions</span>
          <h2>{assetIdentifier ?? "Holders of filtered securities"}</h2>
          {assetIdentifier ? (
            <p>
              {resolvedPortfolioCount} portfolio{resolvedPortfolioCount === 1 ? "" : "s"} {resolvedPortfolioCount === 1 ? "holds" : "hold"} this
              asset in their own latest available weight snapshot.
            </p>
          ) : (
            <p>
              {resolvedPortfolioCount} portfolio{resolvedPortfolioCount === 1 ? "" : "s"} {resolvedPortfolioCount === 1 ? "holds" : "hold"} {resolvedMatchedAssetCount} of {resolvedRequestedAssetCount} filtered securities across {holdings.length} current position{holdings.length === 1 ? "" : "s"}.
            </p>
          )}
        </header>
        <div className="comparison-grid portfolio-holders-detail-grid" style={{ height }}>
          <AgGridReact<PortfolioHolding>
            theme={theme}
            rowData={holdings}
            columnDefs={columns}
            defaultColDef={{ sortable: true, resizable: true }}
            animateRows={false}
            ensureDomOrder
            headerHeight={headerHeight}
            rowHeight={rowHeight}
            rowBuffer={8}
          />
        </div>
      </section>
    </QuickAnalyticsDialog>
  );
}

function formatWeight(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(value);
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return "—";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}
