import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  History,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useAssetActions } from "@/components/data-grid/asset-action-provider";
import {
  QuickAnalyticsDialog,
  QuickHistory,
  type QuickMetric,
  type QuickSeries,
  type QuickWindow,
} from "@/components/quick-analytics";
import { EmptyState, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import {
  fixedIncomeCoreGet,
  fixedIncomeCorePost,
} from "./providers/current-market-data-adapter";
import { TabularFrameSchema, type TabularFrame } from "@/lib/api/types";
import { useAsyncResource } from "@/lib/async-resource";

import {
  BondFiltersSchema,
  BondHistoryResponseSchema,
  bondRows,
  bondPage,
  historyStatistics,
  type BondFilters,
  type BondHistoryPeriod,
  type BondHistoryResponse,
  type BondRow,
  type BondSortField,
} from "./bonds-model";

const PAGE_SIZES = [25, 50, 100] as const;
type BoundedBondHistoryPeriod = Exclude<BondHistoryPeriod, "all">;

const HISTORY_WINDOWS: Array<QuickWindow & { id: BoundedBondHistoryPeriod }> = [
  { id: "1m", label: "1M", days: 30 },
  { id: "3m", label: "3M", days: 90 },
  { id: "6m", label: "6M", days: 180 },
  { id: "1y", label: "1Y", days: 365 },
];
const HISTORY_METRICS: QuickMetric[] = [
  { id: "yield", label: "Yield", unit: "percent", decimals: 4, favorableDirection: "lower" },
];

export function BondsPage() {
  const [valuationDate, setValuationDate] = useState("");
  const [securityType, setSecurityType] = useState("M");
  const [issuer, setIssuer] = useState("");
  const [series, setSeries] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(25);
  const [sortBy, setSortBy] = useState<BondSortField>("instrument");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [historyBond, setHistoryBond] = useState<BondRow | null>(null);
  const [historyPeriod, setHistoryPeriod] = useState<BoundedBondHistoryPeriod>("3m");
  const debouncedSearch = useDebouncedValue(search, 300);

  const filters = useAsyncResource({
    key: ["fixed-income-analytics", "bond-filters", valuationDate, securityType, issuer],
    loader: (signal) => loadBondFilters({ valuationDate, securityType, issuer }, signal),
    staleTime: 5 * 60_000,
  });
  const resolvedValuationDate = valuationDate || filters.data?.selected_valuation_date || "";

  const bonds = useAsyncResource({
    key: [
      "fixed-income-analytics",
      "bonds",
      resolvedValuationDate,
      securityType,
      issuer,
      series,
      debouncedSearch,
      page,
      pageSize,
      sortBy,
      sortDirection,
    ],
    loader: (signal) => loadBonds({
      valuationDate: resolvedValuationDate,
      securityType,
      issuer,
      series,
      query: debouncedSearch,
      page,
      pageSize,
      sortBy,
      sortDirection,
    }, signal),
    enabled: Boolean(filters.data),
    staleTime: 30_000,
  });

  const rows = useMemo(() => bondRows(bonds.data), [bonds.data]);
  const pageInfo = bondPage(bonds.data);
  const loading = filters.isLoading || bonds.isLoading;
  const error = filters.error ?? bonds.error;

  function changeSort(field: BondSortField) {
    if (sortBy === field) setSortDirection((value) => value === "asc" ? "desc" : "asc");
    else {
      setSortBy(field);
      setSortDirection("asc");
    }
    setPage(1);
  }

  function clearFilters() {
    setSecurityType("M");
    setIssuer("");
    setSeries("");
    setSearch("");
    setPage(1);
  }

  return (
    <>
      <PageHeader
        eyebrow="Fixed Income Analytics"
        title="Bonds"
        description="Search Valmer bonds, inspect current valuation fields, and open bounded observed-yield history."
        actions={
          <button
            className="button secondary"
            onClick={() => { filters.refetch(); bonds.refetch(); }}
            disabled={filters.isFetching || bonds.isFetching}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        }
      />

      <Panel title="Bond filters" note="Security type, issuer, and series filters are applied directly to Valmer bonds.">
        <div className="bonds-filter-grid">
          <label className="field">
            <span>Provider</span>
            <select className="select" value="valmer" disabled aria-label="Market data provider">
              <option value="valmer">Valmer</option>
            </select>
          </label>
          <label className="field">
            <span>Valuation date</span>
            <select
              className="select"
              value={resolvedValuationDate}
              onChange={(event) => {
                setValuationDate(event.target.value);
                setSecurityType("M");
                setIssuer("");
                setSeries("");
                setPage(1);
              }}
            >
              {(filters.data?.valuation_dates ?? []).map((value) => (
                <option value={value} key={value}>{displayDate(value)}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Security type</span>
            <select
              className="select"
              value={securityType}
              onChange={(event) => {
                setSecurityType(event.target.value);
                setIssuer("");
                setSeries("");
                setPage(1);
              }}
            >
              <option value="">All types</option>
              {(filters.data?.security_types ?? []).map((value) => (
                <option value={value} key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Issuer</span>
            <select
              className="select"
              value={issuer}
              disabled={!securityType}
              onChange={(event) => {
                setIssuer(event.target.value);
                setSeries("");
                setPage(1);
              }}
            >
              <option value="">All issuers</option>
              {(filters.data?.issuers ?? []).map((value) => (
                <option value={value} key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Series</span>
            <select
              className="select"
              value={series}
              disabled={!issuer}
              onChange={(event) => { setSeries(event.target.value); setPage(1); }}
            >
              <option value="">All series</option>
              {(filters.data?.series ?? []).map((value) => (
                <option value={value} key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="field bonds-search-field">
            <span>Search</span>
            <span className="bonds-search-control">
              <Search size={14} aria-hidden="true" />
              <input
                className="input"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                placeholder="Instrument, issuer, series, or name"
              />
            </span>
          </label>
          <button className="button ghost bonds-clear-button" onClick={clearFilters}>
            <X size={14} /> Clear
          </button>
        </div>
      </Panel>

      <QueryMessage loading={loading} error={error} message="Loading Valmer bonds…" />
      {bonds.data && (
        <Panel
          title="Bonds"
          note={`${formatInteger(pageInfo.totalRows)} instruments · ${displayDate(pageInfo.valuationDate)} · Valmer`}
          actions={
            <label className="bonds-page-size">
              <span>Rows</span>
              <select
                className="select"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value) as typeof pageSize);
                  setPage(1);
                }}
              >
                {PAGE_SIZES.map((value) => <option value={value} key={value}>{value}</option>)}
              </select>
            </label>
          }
        >
          {rows.length ? (
            <BondTable
              rows={rows}
              sortBy={sortBy}
              sortDirection={sortDirection}
              onSort={changeSort}
              onHistory={(bond) => {
                setHistoryPeriod("3m");
                setHistoryBond(bond);
              }}
            />
          ) : (
            <EmptyState>No bonds match the current filters.</EmptyState>
          )}
          <BondPagination
            page={pageInfo.page}
            totalPages={pageInfo.totalPages}
            totalRows={pageInfo.totalRows}
            pageSize={pageInfo.pageSize}
            onPage={setPage}
          />
        </Panel>
      )}

      {historyBond && (
        <BondHistoryDialog
          bond={historyBond}
          valuationDate={resolvedValuationDate || pageInfo.valuationDate}
          period={historyPeriod}
          onPeriod={setHistoryPeriod}
          onClose={() => setHistoryBond(null)}
        />
      )}
    </>
  );
}

function BondTable({
  rows,
  sortBy,
  sortDirection,
  onSort,
  onHistory,
}: {
  rows: BondRow[];
  sortBy: BondSortField;
  sortDirection: "asc" | "desc";
  onSort: (field: BondSortField) => void;
  onHistory: (bond: BondRow) => void;
}) {
  const assetActions = useAssetActions();
  const openAssetMenu = (row: BondRow, element: Element) => {
    assetActions.openFromElement(row.assetIdentifier, element);
  };
  return (
    <div className="bonds-table-wrap">
      <table className="bonds-table">
        <thead>
          <tr>
            <SortableHeader field="instrument" label="Instrument" {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="issuer" label="Issuer" {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="series" label="Series" {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="rating" label="Rating" {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="yield_rate" label="Yield" numeric {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="spread" label="Spread" numeric {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="clean_price" label="Clean" numeric {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="dirty_price" label="Dirty" numeric {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="duration" label="Duration" numeric {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="maturity_date" label="Maturity" {...{ sortBy, sortDirection, onSort }} />
            <SortableHeader field="liquidity" label="Liquidity" numeric {...{ sortBy, sortDirection, onSort }} />
            <th className="bonds-actions-heading">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.assetUid || row.assetIdentifier}>
              <td>
                <button
                  className="bonds-instrument-cell asset-cell-button"
                  type="button"
                  onClick={(event) => openAssetMenu(row, event.currentTarget)}
                  aria-label={`Open actions for ${row.assetIdentifier}`}
                >
                  <span><b>{row.securityType || "—"}</b><strong>{row.assetIdentifier}</strong></span>
                  <small title={row.name}>{row.name}</small>
                </button>
              </td>
              <td>{row.issuer || "—"}</td>
              <td>{row.series || "—"}</td>
              <td>
                <span className="bonds-rating-cell">
                  <strong>{row.rating ?? "—"}</strong>
                  {row.ratingAgency && <small>{row.ratingAgency}</small>}
                </span>
              </td>
              <td className="numeric">{formatMetric(row.yieldRate, "%")}</td>
              <td className="numeric">{formatMetric(row.spread, "%")}</td>
              <td className="numeric">{formatMetric(row.cleanPrice)}</td>
              <td className="numeric">{formatMetric(row.dirtyPrice)}</td>
              <td className="numeric">{formatMetric(row.duration)}</td>
              <td>{displayDate(row.maturityDate)}</td>
              <td className="numeric">{formatMetric(row.liquidity)}</td>
              <td>
                <span className="bonds-row-actions">
                  <button
                    className="bonds-icon-button"
                    type="button"
                    onClick={(event) => openAssetMenu(row, event.currentTarget)}
                    title="Open asset actions"
                    aria-label={`Open actions for ${row.assetIdentifier}`}
                  >
                    <Ellipsis size={15} />
                  </button>
                  <button
                    className="bonds-icon-button"
                    onClick={() => onHistory(row)}
                    title="View quote history"
                    aria-label={`View quote history for ${row.assetIdentifier}`}
                  >
                    <History size={15} />
                  </button>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SortableHeader({
  field,
  label,
  numeric = false,
  sortBy,
  sortDirection,
  onSort,
}: {
  field: BondSortField;
  label: string;
  numeric?: boolean;
  sortBy: BondSortField;
  sortDirection: "asc" | "desc";
  onSort: (field: BondSortField) => void;
}) {
  const active = sortBy === field;
  return (
    <th className={numeric ? "numeric" : undefined} aria-sort={active ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
      <button className="bonds-sort-button" onClick={() => onSort(field)} data-active={active}>
        {label}
        {active && (sortDirection === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
      </button>
    </th>
  );
}

function BondPagination({
  page,
  totalPages,
  totalRows,
  pageSize,
  onPage,
}: {
  page: number;
  totalPages: number;
  totalRows: number;
  pageSize: number;
  onPage: (page: number) => void;
}) {
  const first = totalRows ? (page - 1) * pageSize + 1 : 0;
  const last = Math.min(page * pageSize, totalRows);
  return (
    <footer className="bonds-pagination">
      <span>{formatInteger(first)}–{formatInteger(last)} of {formatInteger(totalRows)}</span>
      <div>
        <button className="bonds-icon-button" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page" title="Previous page">
          <ChevronLeft size={16} />
        </button>
        <strong>Page {page} of {totalPages}</strong>
        <button className="bonds-icon-button" onClick={() => onPage(page + 1)} disabled={page >= totalPages} aria-label="Next page" title="Next page">
          <ChevronRight size={16} />
        </button>
      </div>
    </footer>
  );
}

function BondHistoryDialog({
  bond,
  valuationDate,
  period,
  onPeriod,
  onClose,
}: {
  bond: BondRow;
  valuationDate: string;
  period: BoundedBondHistoryPeriod;
  onPeriod: (period: BoundedBondHistoryPeriod) => void;
  onClose: () => void;
}) {
  const history = useAsyncResource({
    key: ["fixed-income-analytics", "bond-history", bond.assetIdentifier, valuationDate, "yield", period],
    loader: (signal) => loadBondHistory({
      assetIdentifier: bond.assetIdentifier,
      valuationDate,
      period,
    }, signal),
    staleTime: 60_000,
  });
  const statistics = historyStatistics(history.data);
  const selectedMetric = HISTORY_METRICS[0];
  const series: QuickSeries[] = history.data ? [{
    id: "valmer",
    label: "Valmer",
    points: history.data.series.rows.flatMap((row) => {
      const time = row.time_index == null ? "" : String(row.time_index);
      const value = Number(row.value);
      return time && Number.isFinite(value) ? [{ time, value }] : [];
    }),
  }] : [];
  const status = history.isLoading ? "loading" : history.error ? "error" : history.data ? "ready" : "idle";

  return (
    <QuickAnalyticsDialog open ariaLabel={`History for ${bond.assetIdentifier}`} onClose={onClose}>
      <QuickHistory
        subject={{
          id: bond.assetIdentifier,
          label: bond.assetIdentifier,
          description: `${bond.securityType} · ${bond.issuer} · ${bond.series} · ${bond.name}`,
        }}
        metrics={HISTORY_METRICS}
        metricId="yield"
        windows={HISTORY_WINDOWS}
        windowId={period}
        onWindowChange={(value) => onPeriod(value as BoundedBondHistoryPeriod)}
        series={series}
        statistics={[
          { id: "current", label: "Current", value: statistics.current },
          { id: "mean", label: "Mean", value: statistics.mean },
          { id: "minimum", label: "Minimum", value: statistics.minimum, tone: "favorable" },
          { id: "maximum", label: "Maximum", value: statistics.maximum, tone: "adverse" },
        ]}
        coverage={{
          observationCount: statistics.observationCount,
          coveragePercent: statistics.coveragePct,
          missingObservations: statistics.missingObservations,
          sourceLabel: `Valmer · ${selectedMetric.label} in percentage points`,
        }}
        status={status}
        errorMessage={history.error?.message}
        height={330}
      />
    </QuickAnalyticsDialog>
  );
}

async function loadBondFilters(
  values: { valuationDate: string; securityType: string; issuer: string },
  signal: AbortSignal,
): Promise<BondFilters> {
  const payload = await fixedIncomeCoreGet<unknown>("/workspace/fixed-income-analytics/bonds/filters", {
    valuation_date: values.valuationDate || undefined,
    security_type: values.securityType || undefined,
    issuer: values.issuer || undefined,
  }, signal);
  return BondFiltersSchema.parse(payload);
}

async function loadBonds(values: {
  valuationDate: string;
  securityType: string;
  issuer: string;
  series: string;
  query: string;
  page: number;
  pageSize: number;
  sortBy: BondSortField;
  sortDirection: "asc" | "desc";
}, signal: AbortSignal): Promise<TabularFrame> {
  const payload = await fixedIncomeCorePost<unknown>("/workspace/fixed-income-analytics/bonds/search", {
    valuation_date: values.valuationDate || null,
    security_type: values.securityType || null,
    issuer: values.issuer || null,
    series: values.series || null,
    query: values.query,
    page: values.page,
    page_size: values.pageSize,
    sort_by: values.sortBy,
    sort_direction: values.sortDirection,
  }, signal);
  return TabularFrameSchema.parse(payload);
}

async function loadBondHistory(values: {
  assetIdentifier: string;
  valuationDate: string;
  period: BondHistoryPeriod;
}, signal: AbortSignal): Promise<BondHistoryResponse> {
  const payload = await fixedIncomeCorePost<unknown>("/workspace/fixed-income-analytics/bonds/history", {
    asset_identifier: values.assetIdentifier,
    valuation_date: values.valuationDate || null,
    metric: "yield",
    period: values.period,
  }, signal);
  return BondHistoryResponseSchema.parse(payload);
}

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [delay, value]);
  return debounced;
}

function formatMetric(value: number | null, suffix = "", digits = 4): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("en", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)}${suffix}`;
}

function formatInteger(value: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(value);
}

function displayDate(value: string | null): string {
  if (!value) return "Unavailable";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.valueOf())
    ? "Unavailable"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}
