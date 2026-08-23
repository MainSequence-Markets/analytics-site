import {
  AllCommunityModule,
  ModuleRegistry,
  type ColDef,
  type ICellRendererParams,
  type ValueFormatterParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { useMemo } from "react";

import { useAssetSecurityMenu } from "@/components/data-grid/use-asset-security-menu";
import { useCommandCenterGridTheme } from "@/components/data-grid/use-command-center-grid-theme";

import {
  moverRank,
  type DailyMoverBoardBucket,
  type DailyMoverBoardSection,
  type DailyMoverDirection,
  type DailyMoverRow,
  type DailyMoverView,
} from "./daily-movers-model";

ModuleRegistry.registerModules([AllCommunityModule]);

type DailyMoverBoardGridRow = {
  rank: number;
  asset_identifier: string;
  name: string;
  security_type: string;
  issuer: string;
  series: string;
  metric: string;
  previous_value: number;
  current_value: number;
  delta_value: number;
  delta_bp: number;
  direction: DailyMoverDirection;
};

export function DailyMoversTableBoard({
  sections,
  view,
}: {
  sections: DailyMoverBoardSection[];
  view: DailyMoverView;
}) {
  return (
    <div className="daily-movers-board">
      {sections.filter((section) => section.rows > 0).map((section) => (
        <section
          className="daily-movers-market-section"
          aria-labelledby={`daily-movers-${section.key}`}
          key={section.key}
        >
          <div className="daily-movers-market-heading">
            <div>
              <span>Market segment</span>
              <h3 id={`daily-movers-${section.key}`}>{section.title}</h3>
            </div>
            <strong>{section.rows.toLocaleString()} instruments</strong>
          </div>
          <div className="daily-movers-table-grid">
            {section.buckets.map((bucket) => (
              <DailyMoverBucketGrid
                bucket={bucket}
                marketSegment={section.key}
                view={view}
                key={bucket.key}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function DailyMoverBucketGrid({
  bucket,
  marketSegment,
  view,
}: {
  bucket: DailyMoverBoardBucket;
  marketSegment: DailyMoverRow["marketSegment"];
  view: DailyMoverView;
}) {
  const { theme } = useCommandCenterGridTheme();
  const assetSecurityMenu = useAssetSecurityMenu<DailyMoverBoardGridRow>();
  const rowData = useMemo(
    () => bucket.rows.map((row) => toGridRow(row, view, marketSegment)),
    [bucket.rows, marketSegment, view],
  );
  const gridHeight = 33 + rowData.length * 48 + 2;

  return (
    <article className="daily-movers-table-card" data-direction={bucket.direction.toLowerCase()}>
      <div className="daily-movers-table-heading">
        <div>
          <h4>{bucket.title}</h4>
          <span>{bucket.note}</span>
        </div>
        <strong>{bucket.rows.length}</strong>
      </div>
      {rowData.length ? (
        <div className="daily-movers-board-grid" style={{ height: gridHeight }}>
          <AgGridReact<DailyMoverBoardGridRow>
            theme={theme}
            rowData={rowData}
            columnDefs={dailyMoverColumnDefs}
            defaultColDef={{
              sortable: true,
              resizable: true,
              suppressHeaderMenuButton: true,
            }}
            animateRows={false}
            ensureDomOrder
            headerHeight={33}
            rowHeight={48}
            rowBuffer={8}
            tooltipShowDelay={180}
            onCellClicked={assetSecurityMenu.openMenu}
          />
        </div>
      ) : (
        <div className="daily-movers-table-empty">No instruments in this bucket</div>
      )}
    </article>
  );
}

const dailyMoverColumnDefs: ColDef<DailyMoverBoardGridRow>[] = [
  {
    field: "rank",
    headerName: "#",
    width: 42,
    minWidth: 42,
    maxWidth: 48,
    suppressSizeToFit: true,
    cellClass: "daily-movers-rank-cell",
  },
  {
    field: "asset_identifier",
    headerName: "Instrument",
    minWidth: 180,
    flex: 1.8,
    cellRenderer: InstrumentCell,
    cellClass: "asset-identifier-cell daily-movers-instrument-cell",
    tooltipValueGetter: ({ data }) => data
      ? `${data.asset_identifier}\n${data.name}\nClick for security analysis, history, or change.`
      : undefined,
  },
  {
    field: "metric",
    headerName: "Type",
    width: 72,
    minWidth: 64,
    maxWidth: 82,
  },
  {
    field: "previous_value",
    headerName: "Previous",
    width: 78,
    minWidth: 72,
    valueFormatter: fixedFour,
    cellClass: "daily-movers-number-cell",
  },
  {
    field: "current_value",
    headerName: "Current",
    width: 78,
    minWidth: 72,
    valueFormatter: fixedFour,
    cellClass: "daily-movers-number-cell",
  },
  {
    field: "delta_value",
    headerName: "Δ %",
    headerTooltip: "Current yield or spread minus the previous observation, in percentage points.",
    width: 78,
    minWidth: 72,
    cellRenderer: SignedChangeCell,
  },
  {
    field: "delta_bp",
    headerName: "Δ bp",
    headerTooltip: "Current yield or spread minus the previous observation, in basis points.",
    width: 72,
    minWidth: 68,
    cellRenderer: SignedBasisPointCell,
  },
];

function toGridRow(
  row: DailyMoverRow,
  view: DailyMoverView,
  marketSegment: DailyMoverRow["marketSegment"],
): DailyMoverBoardGridRow {
  return {
    rank: moverRank(row, view, marketSegment),
    asset_identifier: row.assetIdentifier,
    name: row.name,
    security_type: row.securityType,
    issuer: row.issuer,
    series: row.series,
    metric: row.metric,
    previous_value: row.previousValue,
    current_value: row.currentValue,
    delta_value: row.currentValue - row.previousValue,
    delta_bp: row.deltaBp,
    direction: row.direction,
  };
}

function InstrumentCell({ data }: ICellRendererParams<DailyMoverBoardGridRow>) {
  if (!data) return null;
  return (
    <div className="daily-movers-instrument">
      <div>
        <span>{data.security_type}</span>
        <strong>{data.issuer}</strong>
        {data.series && <b>{data.series}</b>}
      </div>
      <small>{data.name}</small>
    </div>
  );
}

function SignedChangeCell({ data, value }: ICellRendererParams<DailyMoverBoardGridRow>) {
  return <SignedValue value={value} direction={data?.direction} digits={4} suffix="%" />;
}

function SignedBasisPointCell({ data, value }: ICellRendererParams<DailyMoverBoardGridRow>) {
  return <SignedValue value={value} direction={data?.direction} digits={1} suffix=" bp" />;
}

function SignedValue({
  value,
  direction,
  digits,
  suffix,
}: {
  value: unknown;
  direction: DailyMoverDirection | undefined;
  digits: number;
  suffix: string;
}) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return (
    <span className="daily-movers-signed-value" data-direction={direction?.toLowerCase()}>
      {numeric > 0 ? "+" : ""}{numeric.toFixed(digits)}{suffix}
    </span>
  );
}

function fixedFour(params: ValueFormatterParams<DailyMoverBoardGridRow>): string {
  const value = Number(params.value);
  return Number.isFinite(value) ? value.toFixed(4) : "—";
}
