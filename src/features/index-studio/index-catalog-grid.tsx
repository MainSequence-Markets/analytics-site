import {
  AllCommunityModule,
  ModuleRegistry,
  type ColDef,
  type RowClickedEvent,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { useMemo } from "react";

import { useCommandCenterGridTheme } from "@/components/data-grid/use-command-center-grid-theme";

import type { IndexIdentity } from "./index-studio-model";

ModuleRegistry.registerModules([AllCommunityModule]);

export function IndexCatalogGrid({
  rows,
  onOpen,
}: {
  rows: IndexIdentity[];
  onOpen: (identifier: string) => void;
}) {
  const { theme, headerHeight, rowHeight } = useCommandCenterGridTheme();
  const columns = useMemo<ColDef<IndexIdentity>[]>(() => [
    {
      field: "display_name",
      headerName: "Index",
      minWidth: 250,
      flex: 1.5,
      cellClass: "index-studio-catalog-primary",
    },
    {
      field: "unique_identifier",
      headerName: "Business identifier",
      minWidth: 230,
      flex: 1.2,
    },
    { field: "index_type", headerName: "Type", minWidth: 150, flex: .7 },
    { field: "calculation_method", headerName: "Calculation", minWidth: 135, flex: .65 },
    { field: "value_format", headerName: "Format", minWidth: 110, flex: .5 },
    {
      field: "description",
      headerName: "Description",
      minWidth: 300,
      flex: 1.8,
      tooltipField: "description",
    },
  ], []);

  return (
    <div className="grid-wrap index-studio-catalog-grid">
      <AgGridReact<IndexIdentity>
        theme={theme}
        rowData={rows}
        columnDefs={columns}
        defaultColDef={{ sortable: true, filter: true, resizable: true }}
        headerHeight={headerHeight}
        rowHeight={rowHeight}
        animateRows={false}
        getRowId={({ data }) => data.unique_identifier}
        onRowClicked={(event: RowClickedEvent<IndexIdentity>) => {
          if (event.data) onOpen(event.data.unique_identifier);
        }}
        tooltipShowDelay={250}
      />
    </div>
  );
}
