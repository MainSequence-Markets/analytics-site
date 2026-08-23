import {
  AllCommunityModule,
  ModuleRegistry,
  type ColDef,
  type ICellRendererParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import type { EChartsCoreOption, EChartsType } from "echarts/core";
import {
  BriefcaseBusiness,
  ChartSpline,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Eye,
  EyeOff,
  Info,
  LoaderCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useCallback, useMemo, useState, type CSSProperties, type ReactNode } from "react";

import { EChart } from "@/components/charts/echart";
import { useAssetActions } from "@/components/data-grid/asset-action-provider";
import {
  useAssetSecurityMenu,
  type AssetMenuActionContext,
} from "@/components/data-grid/use-asset-security-menu";
import { useCommandCenterGridTheme } from "@/components/data-grid/use-command-center-grid-theme";
import { QuickSpreadDialog } from "@/components/quick-analytics";
import { EmptyState, PageHeader, Panel, QueryMessage } from "@/components/ui/surfaces";
import { useAsyncResource } from "@/lib/async-resource";
import {
  universeGroupUids,
  universePortfolioUids,
} from "@/lib/universe/model";
import { useWorkspaceUniverse } from "@/features/portfolio-analytics/universe";
import {
  loadPortfolioHolders,
  portfolioHolderFingerprint,
  portfolioHoldersByAssetUid,
  PortfolioHoldersDialog,
  type PortfolioHolding,
} from "@/features/portfolio-analytics/holders";

import {
  comparisonCellFormat,
  comparisonRegression,
  comparisonRows,
  comparisonScatterRows,
  type BondComparisonAxis,
  type BondComparisonColor,
  type BondComparisonRow,
  type BondComparisonScatterRow,
} from "./bond-comparison-model";
import {
  loadBondComparison,
  loadBondComparisonFilters,
} from "./bond-comparison-client";
import {
  BOND_REFERENCE_SPREAD_METRIC,
  BOND_REFERENCE_SPREAD_WINDOWS,
  BOND_REFERENCE_YIELD_METRICS,
  bondReferenceSpreadDataSource,
  bondReferenceSpreadSelection,
  type BondReferenceSpreadSelection,
} from "./bond-reference-quick-spread";

ModuleRegistry.registerModules([AllCommunityModule]);

type ComparisonDraft = {
  valuationDate: string;
  securityTypes: string[];
  issuers: string[];
  currencies: string[];
  sectors: string[];
  ratings: string[];
  rateTypes: string[];
  resetTypes: string[];
  minDays: number;
  maxDays: number;
};

type HolderLookupRequest = { fingerprint: string; assetUids: string[] };
type HolderDialogState = { assetIdentifier: string; holdings: PortfolioHolding[] };

const DEFAULT_FILTERS: ComparisonDraft = {
  valuationDate: "",
  securityTypes: [],
  issuers: [],
  currencies: [],
  sectors: [],
  ratings: [],
  rateTypes: [],
  resetTypes: [],
  minDays: 1,
  maxDays: 12000,
};
const PAGE_SIZE = 50;

export function BondComparisonPage() {
  const assetActions = useAssetActions();
  const workspace = useWorkspaceUniverse();
  const [draft, setDraft] = useState<ComparisonDraft>(DEFAULT_FILTERS);
  const [applied, setApplied] = useState<ComparisonDraft>(DEFAULT_FILTERS);
  const [axis, setAxis] = useState<BondComparisonAxis>("yield");
  const [colorBy, setColorBy] = useState<BondComparisonColor>("securityType");
  const [showLabels, setShowLabels] = useState(false);
  const [showChart, setShowChart] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [sortKey, setSortKey] = useState<ComparisonColumnKey>("yieldRate");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [visibleColumns, setVisibleColumns] = useState<Set<ComparisonColumnKey>>(
    () => new Set(COMPARISON_COLUMNS.filter((column) => column.defaultVisible).map((column) => column.key)),
  );
  const [referenceSpread, setReferenceSpread] = useState<BondReferenceSpreadSelection | null>(null);
  const [holderLookupRequest, setHolderLookupRequest] = useState<HolderLookupRequest | null>(null);
  const [showAllHolders, setShowAllHolders] = useState(false);
  const [holderDialog, setHolderDialog] = useState<HolderDialogState | null>(null);

  const scopedSecurityType = draft.securityTypes.length === 1 ? draft.securityTypes[0] : "";
  const filters = useAsyncResource({
    key: ["fixed-income-analytics", "bond-comparison-filters", draft.valuationDate, scopedSecurityType],
    loader: (signal) => loadBondComparisonFilters({
      valuationDate: draft.valuationDate,
      securityType: scopedSecurityType,
    }, signal),
    staleTime: 5 * 60_000,
  });
  const resolvedValuationDate = draft.valuationDate || filters.data?.selected_valuation_date || "";
  const comparisonScope = useMemo(() => {
    if (!workspace.commit) return null;
    if (workspace.commit.mode === "market") {
      return { scope: "market" as const, groupUids: [], portfolioUids: [] };
    }
    return {
      scope: "portfolio_universe" as const,
      groupUids: universeGroupUids(workspace.commit.universe),
      portfolioUids: universePortfolioUids(workspace.commit.universe),
    };
  }, [workspace.commit]);
  const comparison = useAsyncResource({
    key: [
      "fixed-income-analytics",
      "bond-comparison",
      JSON.stringify(applied),
      axis,
      workspace.commit?.revision ?? "unconfigured",
    ],
    loader: (signal) => loadBondComparison({
      ...applied,
      valuationDate: applied.valuationDate,
      axis,
      scope: comparisonScope?.scope ?? "market",
      groupUids: comparisonScope?.groupUids ?? [],
      portfolioUids: comparisonScope?.portfolioUids ?? [],
    }, signal),
    enabled: Boolean(comparisonScope) && hasUniverseFilter(applied),
    staleTime: 45_000,
  });
  const rows = useMemo(() => comparisonRows(comparison.data?.instruments), [comparison.data]);
  const scatterRows = useMemo(
    () => comparisonScatterRows(comparison.data?.scatter),
    [comparison.data],
  );
  const regression = comparisonRegression(comparison.data?.regression);
  const chartOption = useMemo(
    () => comparisonScatterOption(scatterRows, regression, axis, colorBy, showLabels),
    [axis, colorBy, regression, scatterRows, showLabels],
  );
  const handleChartReady = useCallback((chart: EChartsType) => {
    const handleClick = (rawEvent: unknown) => {
      const event = rawEvent as {
        data?: unknown;
        event?: { event?: unknown; offsetX?: number; offsetY?: number };
      };
      const data = Array.isArray(event.data) ? event.data : [];
      const assetIdentifier = typeof data[4] === "string" ? data[4].trim() : "";
      if (!assetIdentifier) return;
      const browserEvent = event.event?.event instanceof MouseEvent ? event.event.event : undefined;
      const bounds = chart.getDom().getBoundingClientRect();
      assetActions.openAtPoint(
        assetIdentifier,
        browserEvent?.clientX ?? bounds.left + (event.event?.offsetX ?? bounds.width / 2),
        browserEvent?.clientY ?? bounds.top + (event.event?.offsetY ?? bounds.height / 2),
      );
    };
    chart.on("click", handleClick);
    return () => chart.off("click", handleClick);
  }, [assetActions]);
  const handleOpenReferenceSpread = useCallback((row: BondComparisonRow) => {
    setReferenceSpread(bondReferenceSpreadSelection(row));
  }, []);
  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (!normalizedSearch) return true;
      return [row.assetIdentifier, row.securityType, row.issuer, row.series, row.name]
        .some((value) => value.toLowerCase().includes(normalizedSearch));
    });
    return sortComparisonRows(filtered, sortKey, sortDirection);
  }, [rows, search, sortDirection, sortKey]);
  const holderAssetUids = useMemo(
    () => [...new Set(filteredRows.map((row) => row.assetUid).filter(Boolean))].sort(),
    [filteredRows],
  );
  const currentHolderFingerprint = portfolioHolderFingerprint(holderAssetUids);
  const portfolioHolders = useAsyncResource({
    key: ["portfolio-holders", holderLookupRequest?.fingerprint ?? "idle"],
    loader: (signal) => loadPortfolioHolders(holderLookupRequest?.assetUids ?? [], signal),
    enabled: Boolean(holderLookupRequest),
    staleTime: 2 * 60_000,
  });
  const holderLookupCurrent = Boolean(
    holderLookupRequest
    && holderLookupRequest.fingerprint === currentHolderFingerprint,
  );
  const holderLookupReady = holderLookupCurrent && Boolean(portfolioHolders.data);
  const holdersByAssetUid = useMemo(
    () => holderLookupReady
      ? portfolioHoldersByAssetUid(portfolioHolders.data)
      : new Map<string, PortfolioHolding[]>(),
    [holderLookupReady, portfolioHolders.data],
  );
  const displayedRows = useMemo(
    () => filteredRows.map((row) => ({
      ...row,
      portfolioHolderCount: holderLookupReady
        ? (holdersByAssetUid.get(row.assetUid)?.length ?? 0)
        : null,
    })),
    [filteredRows, holderLookupReady, holdersByAssetUid],
  );
  const effectiveVisibleColumns = useMemo(() => {
    const next = new Set(visibleColumns);
    if (!holderLookupReady) next.delete("portfolioHolderCount");
    return next;
  }, [holderLookupReady, visibleColumns]);
  const totalPages = Math.max(1, Math.ceil(displayedRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = displayedRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const loading = filters.isLoading || comparison.isLoading;
  const error = filters.error ?? comparison.error;

  function applyFilters(next: ComparisonDraft = draft) {
    if (!hasUniverseFilter(next)) return;
    setApplied({ ...next, valuationDate: next.valuationDate || resolvedValuationDate });
    setPage(1);
  }

  function clearFilters() {
    setDraft({ ...DEFAULT_FILTERS, securityTypes: [] });
  }

  function changeAxis(nextAxis: BondComparisonAxis) {
    setAxis(nextAxis);
    setPage(1);
  }

  function requestPortfolioHolders() {
    if (!holderAssetUids.length) return;
    setShowAllHolders(true);
    setVisibleColumns((current) => new Set(current).add("portfolioHolderCount"));
    if (holderLookupRequest?.fingerprint === currentHolderFingerprint) return;
    setHolderLookupRequest({
      fingerprint: currentHolderFingerprint,
      assetUids: holderAssetUids,
    });
  }

  function openPortfolioHolders(row: BondComparisonRow) {
    const holdings = holdersByAssetUid.get(row.assetUid) ?? [];
    if (!holdings.length) return;
    setShowAllHolders(false);
    setHolderDialog({ assetIdentifier: row.assetIdentifier, holdings });
  }

  function changeSort(key: ComparisonColumnKey) {
    if (key === sortKey) setSortDirection((value) => value === "asc" ? "desc" : "asc");
    else {
      setSortKey(key);
      setSortDirection("asc");
    }
    setPage(1);
  }

  return (
    <>
      <PageHeader
        eyebrow="Fixed Income Analytics"
        title="Bond Comparison"
        description={`Compare Valmer bonds across market and selected portfolio sources · ${displayDate(comparison.data?.valuation_date || resolvedValuationDate)}`}
        actions={
          <button
            className="button secondary"
            onClick={() => { filters.refetch(); comparison.refetch(); }}
            disabled={filters.isFetching || comparison.isFetching}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        }
      />

      <Panel title="Bond filters" note="Filters are executed in SQL; the instrument catalog is never loaded into the browser.">
        <div className="comparison-filter-toolbar">
          <MultiSelectFilter label="Security Type" placeholder="Choose Security Type" options={filters.data?.security_types ?? []} selected={draft.securityTypes} onChange={(values) => setDraft((current) => ({ ...current, securityTypes: values, issuers: [], ratings: [], resetTypes: [] }))} />
          <MultiSelectFilter label="Issuer" options={filters.data?.issuers ?? []} selected={draft.issuers} onChange={(values) => setDraft((current) => ({ ...current, issuers: values }))} searchable />
          <MultiSelectFilter label="Currency" options={filters.data?.currencies ?? []} selected={draft.currencies} onChange={(values) => setDraft((current) => ({ ...current, currencies: values }))} />
          <MultiSelectFilter label="Sector" options={filters.data?.sectors ?? []} selected={draft.sectors} onChange={(values) => setDraft((current) => ({ ...current, sectors: values }))} searchable />
          <MultiSelectFilter label="Rating" options={filters.data?.ratings ?? []} selected={draft.ratings} onChange={(values) => setDraft((current) => ({ ...current, ratings: values }))} searchable />
          <label className="comparison-days-filter"><span>Term (days)</span><input className="input" type="number" min={0} max={draft.maxDays} value={draft.minDays} onChange={(event) => setDraft((current) => ({ ...current, minDays: Number(event.target.value) }))} aria-label="Minimum days to maturity" /><b>–</b><input className="input" type="number" min={draft.minDays} max={36500} value={draft.maxDays} onChange={(event) => setDraft((current) => ({ ...current, maxDays: Number(event.target.value) }))} aria-label="Maximum days to maturity" /></label>
          <MultiSelectFilter label="Rate Type" options={filters.data?.rate_types ?? []} selected={draft.rateTypes} onChange={(values) => setDraft((current) => ({ ...current, rateTypes: values }))} />
          <MultiSelectFilter label="Reset Type" options={filters.data?.reset_types ?? []} selected={draft.resetTypes} onChange={(values) => setDraft((current) => ({ ...current, resetTypes: values }))} searchable />
          <button className="button ghost" onClick={clearFilters}><X size={14} /> Clear</button>
        </div>
        <div className="comparison-filter-footer">
          <span className="panel-note">{formatInteger(filters.data?.instrument_count ?? 0)} instruments in the current source scope</span>
          <button className="button primary" onClick={() => applyFilters()} disabled={!hasUniverseFilter(draft) || loading}>
            <Search size={14} /> Run comparison
          </button>
        </div>
      </Panel>

      <QueryMessage loading={loading} error={error} message="Running bond comparison…" />
      {comparison.data && showChart && (
        <Panel
          title={`Duration vs ${axis === "yield" ? "Yield" : "Spread"}`}
          note={regression.status === "ready" && regression.slope != null && regression.intercept != null
            ? `Regression: y = ${formatNumber(regression.slope, 4)}x + ${formatNumber(regression.intercept, 4)} · R² ${formatNumber(regression.rSquared, 4)} · n ${formatInteger(regression.observationCount)}`
            : `Regression unavailable · n ${formatInteger(regression.observationCount)}`}
          actions={<button className="button ghost" onClick={() => setShowChart(false)}><EyeOff size={14} /> Hide</button>}
        >
          <div className="comparison-chart-toolbar">
            <span>Y axis</span>
            <div className="tabs comparison-tabs" role="group" aria-label="Comparison chart axis">
              <button className="tab" data-active={axis === "yield"} onClick={() => changeAxis("yield")}>Yield</button>
              <button className="tab" data-active={axis === "spread"} onClick={() => changeAxis("spread")}>Spread</button>
            </div>
            <span>Color</span>
            <div className="tabs comparison-tabs" role="group" aria-label="Comparison chart color">
              {([
                ["securityType", "Security Type"],
                ["rateType", "Rate Type"],
                ["resetType", "Reset Type"],
                ["marketSegment", "Market Segment"],
              ] as Array<[BondComparisonColor, string]>).map(([value, label]) => (
                <button className="tab" data-active={colorBy === value} onClick={() => setColorBy(value)} key={value}>{label}</button>
              ))}
            </div>
            <button className="button secondary" data-active={showLabels} onClick={() => setShowLabels((value) => !value)}>Labels</button>
          </div>
          <EChart
            option={chartOption}
            height={480}
            ariaLabel={`Duration versus ${axis} bond comparison scatter plot`}
            onReady={handleChartReady}
          />
        </Panel>
      )}
      {comparison.data && !showChart && (
        <button className="button secondary comparison-show-chart" onClick={() => setShowChart(true)}><Eye size={14} /> Show comparison chart</button>
      )}

      {comparison.data && (
        <Panel title={`Results (${formatInteger(displayedRows.length)})`} note={`${formatInteger(rows.length)} instruments returned by the applied scope and market filters`}>
          <div className="comparison-results-toolbar">
            <span className="bonds-search-control comparison-table-search"><Search size={14} /><input className="input" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search security type, issuer, series, or name" /></span>
            <button
              className={`button secondary portfolio-holder-lookup${holderLookupCurrent && portfolioHolders.isFetching ? " is-loading" : ""}`}
              data-active={holderLookupReady}
              onClick={requestPortfolioHolders}
              disabled={!holderAssetUids.length || (holderLookupCurrent && portfolioHolders.isFetching)}
              title="Search every accessible portfolio's latest weight snapshot for the filtered instruments"
            >
              {holderLookupCurrent && portfolioHolders.isFetching
                ? <LoaderCircle size={14} />
                : <BriefcaseBusiness size={14} />}
              {holderLookupCurrent && portfolioHolders.isFetching
                ? "Finding holders…"
                : holderLookupReady
                  ? `View holder positions · ${formatInteger(portfolioHolders.data?.portfolioCount ?? 0)} portfolios`
                  : "Find holders"}
            </button>
            <ColumnChooser visible={effectiveVisibleColumns} onChange={setVisibleColumns} />
            <button className="button secondary" onClick={() => downloadComparisonCsv(displayedRows, effectiveVisibleColumns)} disabled={!displayedRows.length}><Download size={14} /> CSV</button>
          </div>
          {holderLookupCurrent && portfolioHolders.error && (
            <div className="portfolio-holder-error" role="alert">
              <span>{portfolioHolders.error.message}</span>
              <button className="button ghost" onClick={requestPortfolioHolders}>Retry</button>
            </div>
          )}
          <div className="comparison-format-key" aria-label="Table conditional-formatting key">
            <span><i data-tone="favorable" /> Lower yield or tighter spread · positive price/carry · cheap</span>
            <span><i data-tone="adverse" /> Higher yield or wider spread · negative price/carry · rich</span>
            <span><i data-tone="watch" /> Rating or market watch</span>
            <small>Bars are centered at zero; direction shows sign and length shows magnitude.</small>
          </div>
          {pageRows.length ? (
            <ComparisonTable
              rows={pageRows}
              visibleColumns={effectiveVisibleColumns}
              sortKey={sortKey}
              sortDirection={sortDirection}
              onSort={changeSort}
              onOpenReferenceSpread={handleOpenReferenceSpread}
              onOpenPortfolioHolders={openPortfolioHolders}
            />
          ) : <EmptyState>No instruments match the current table search.</EmptyState>}
          <footer className="bonds-pagination">
            <span>{formatInteger(displayedRows.length ? (safePage - 1) * PAGE_SIZE + 1 : 0)}–{formatInteger(Math.min(safePage * PAGE_SIZE, displayedRows.length))} of {formatInteger(displayedRows.length)}</span>
            <div>
              <button className="bonds-icon-button" onClick={() => setPage(safePage - 1)} disabled={safePage <= 1} aria-label="Previous page" title="Previous page"><ChevronLeft size={16} /></button>
              <strong>Page {safePage} of {totalPages}</strong>
              <button className="bonds-icon-button" onClick={() => setPage(safePage + 1)} disabled={safePage >= totalPages} aria-label="Next page" title="Next page"><ChevronRight size={16} /></button>
            </div>
          </footer>
          <div className="comparison-source-strip">
            {comparison.data.source_status.rows.map((row) => (
              <span data-status={String(row.status ?? "")} title={String(row.detail ?? "")} key={String(row.capability)}>{comparisonCapabilityLabel(row)}</span>
            ))}
          </div>
          <p className="comparison-methodology-note">
            <Info size={13} />
            <span><strong>1Y spread z-score:</strong> requires at least 30 valid SOBRETASA observations in the 365 days before the valuation date.</span>
          </p>
        </Panel>
      )}
      {referenceSpread && (
        <QuickSpreadDialog
          subject={referenceSpread.subject}
          comparisons={[referenceSpread.comparison]}
          metrics={BOND_REFERENCE_YIELD_METRICS}
          spreadMetric={BOND_REFERENCE_SPREAD_METRIC}
          dataSource={bondReferenceSpreadDataSource}
          dataSourceId="valmer-bond-reference-yield"
          windows={BOND_REFERENCE_SPREAD_WINDOWS}
          initialMetricId="yield"
          initialWindowId="3m"
          asOf={referenceSpread.asOf}
          formulaLabel={`${referenceSpread.subject.label} yield - ${referenceSpread.comparison.label} yield; common Valmer observation dates only.`}
          underlyingLabel="Valmer yield"
          spreadLabel="Yield spread"
          emptyMessage="No common Valmer yield observations exist for this window."
          onClose={() => setReferenceSpread(null)}
        />
      )}
      {holderDialog && (
        <PortfolioHoldersDialog
          assetIdentifier={holderDialog.assetIdentifier}
          holdings={holderDialog.holdings}
          onClose={() => setHolderDialog(null)}
        />
      )}
      {showAllHolders && holderLookupReady && portfolioHolders.data && (
        <PortfolioHoldersDialog
          holdings={portfolioHolders.data.holdings}
          requestedAssetCount={portfolioHolders.data.requestedAssetCount}
          matchedAssetCount={portfolioHolders.data.matchedAssetCount}
          portfolioCount={portfolioHolders.data.portfolioCount}
          onClose={() => setShowAllHolders(false)}
        />
      )}
    </>
  );
}

function MultiSelectFilter({ label, placeholder, options, selected, onChange, searchable = false }: { label: string; placeholder?: string; options: string[]; selected: string[]; onChange: (values: string[]) => void; searchable?: boolean }) {
  const [query, setQuery] = useState("");
  const visibleOptions = query ? options.filter((value) => value.toLowerCase().includes(query.toLowerCase())) : options;
  return (
    <details className="comparison-filter-menu">
      <summary><span>{selected.length > 0 ? label : placeholder ?? label}</span>{selected.length > 0 && <b>{selected.length}</b>}<ChevronDown size={13} /></summary>
      <div className="comparison-filter-popover">
        {searchable && <input className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search options" aria-label={`Search ${label}`} />}
        <div className="comparison-filter-options">
          {visibleOptions.map((option) => (
            <label key={option}><input type="checkbox" checked={selected.includes(option)} onChange={() => onChange(selected.includes(option) ? selected.filter((value) => value !== option) : [...selected, option])} /><span>{option}</span></label>
          ))}
        </div>
        {selected.length > 0 && <button className="button ghost" onClick={() => onChange([])}>Clear selection</button>}
      </div>
    </details>
  );
}

type ComparisonColumnKey = keyof BondComparisonRow;
type ComparisonColumnGroup = "Identity" | "Relative Value" | "Valuation & Quotes" | "Carry & Coupon" | "Risk" | "Market & History";
type ComparisonColumnFormat = "number" | "integer" | "percent" | "signedPercent" | "decimalPercent" | "basisPoints" | "signedBasisPoints" | "date" | "datetime";

type ComparisonColumn = {
  key: ComparisonColumnKey;
  label: string;
  group: ComparisonColumnGroup;
  description: string;
  numeric?: boolean;
  format?: ComparisonColumnFormat;
  defaultVisible: boolean;
  assetIdentifierField?: ComparisonColumnKey;
  render?: (row: BondComparisonRow) => ReactNode;
};

const COMPARISON_COLUMNS: ComparisonColumn[] = [
  { key: "assetIdentifier", label: "Instrument", group: "Identity", description: "Canonical Valmer instrument identifier.", defaultVisible: true, assetIdentifierField: "assetIdentifier", render: (row) => <span className="comparison-security-link"><b>{row.securityType}</b><span>{row.issuer} {row.series}</span></span> },
  { key: "securityType", label: "Security Type", group: "Identity", description: "Valmer security-type code.", defaultVisible: false },
  { key: "issuer", label: "Issuer", group: "Identity", description: "Valmer issuer code.", defaultVisible: false },
  { key: "portfolioHolderCount", label: "Portfolio Holders", group: "Identity", description: "All accessible portfolios with a non-zero position in their latest weight snapshot. Click a non-zero count for details.", format: "integer", numeric: true, defaultVisible: false },
  { key: "groupNames", label: "Scope Groups", group: "Identity", description: "Selected analysis-scope groups that hold this instrument.", defaultVisible: false },
  { key: "portfolioNames", label: "Scope Portfolios", group: "Identity", description: "Selected analysis-scope portfolios that hold this instrument.", defaultVisible: false },
  { key: "groupCount", label: "Scope Group Count", group: "Identity", description: "Number of selected analysis-scope groups represented by the instrument.", format: "integer", numeric: true, defaultVisible: false },
  { key: "portfolioCount", label: "Scope Portfolio Count", group: "Identity", description: "Number of selected analysis-scope portfolios holding the instrument.", format: "integer", numeric: true, defaultVisible: false },
  { key: "series", label: "Series", group: "Identity", description: "Instrument series.", defaultVisible: false },
  { key: "name", label: "Name", group: "Identity", description: "Full Valmer instrument name.", defaultVisible: false },
  { key: "sector", label: "Sector", group: "Identity", description: "Valmer sector classification.", defaultVisible: false },
  { key: "currency", label: "Currency", group: "Identity", description: "Issue currency.", defaultVisible: false },
  { key: "rateType", label: "Rate Type", group: "Identity", description: "Shared fixed/floating classifier used across Fixed Income Analytics.", defaultVisible: true },
  { key: "resetType", label: "Reset Type", group: "Identity", description: "Coupon reset reference or fixed-rate designation.", defaultVisible: true },
  { key: "marketSegment", label: "Market Segment", group: "Identity", description: "Shared government/corporate segment classifier.", defaultVisible: false },
  { key: "rating", label: "Rating", group: "Identity", description: "Preferred available rating in HR, Fitch, S&P, Moody's order.", defaultVisible: true },
  { key: "ratingAgency", label: "Rating Agency", group: "Identity", description: "Agency supplying the preferred rating.", defaultVisible: false },
  { key: "maturityDate", label: "Maturity", group: "Identity", description: "Contractual maturity date.", format: "date", defaultVisible: false },
  { key: "daysToMaturity", label: "Days", group: "Identity", description: "Calendar days from valuation date to maturity.", numeric: true, format: "integer", defaultVisible: true },
  { key: "referenceMBond", label: "Reference M-Bond", group: "Relative Value", description: "Nearest unexpired quoted M/BONOS by absolute maturity-date distance. Click for asset and comparison actions.", defaultVisible: true, assetIdentifierField: "referenceMBondIdentifier" },
  { key: "referenceMBondIdentifier", label: "Reference ID", group: "Relative Value", description: "Canonical identifier of the assigned reference M-Bond. Click for asset and comparison actions.", defaultVisible: false, assetIdentifierField: "referenceMBondIdentifier" },
  { key: "referenceMBondYield", label: "Reference Yield", group: "Relative Value", description: "Current Valmer yield of the assigned reference M-Bond.", numeric: true, format: "percent", defaultVisible: false },
  { key: "yieldVsReferenceBp", label: "Yield vs Reference", group: "Relative Value", description: "Instrument yield minus reference M-Bond yield, in basis points.", numeric: true, format: "basisPoints", defaultVisible: true },
  { key: "placementYield", label: "Placement Yield", group: "Relative Value", description: "Original Valmer placement yield.", numeric: true, format: "percent", defaultVisible: false },
  { key: "placementSpread", label: "Placement Spread", group: "Relative Value", description: "Original Valmer placement spread.", numeric: true, format: "percent", defaultVisible: true },
  { key: "yieldVsPlacementBp", label: "Yield vs Placement", group: "Relative Value", description: "Current yield minus placement yield, in basis points.", numeric: true, format: "signedBasisPoints", defaultVisible: false },
  { key: "spreadVsPlacementBp", label: "Spread vs Placement", group: "Relative Value", description: "Current spread minus placement spread, in basis points.", numeric: true, format: "signedBasisPoints", defaultVisible: false },
  { key: "spreadMean1Y", label: "Spread Mean 1Y", group: "Relative Value", description: "Mean Valmer spread over the trailing 365 days.", numeric: true, format: "percent", defaultVisible: false },
  { key: "spreadStd1Y", label: "Spread Std 1Y", group: "Relative Value", description: "Population standard deviation of trailing-365-day Valmer spread.", numeric: true, format: "percent", defaultVisible: false },
  { key: "spreadObservations1Y", label: "Spread Obs. 1Y", group: "Relative Value", description: "Non-null spread observations used by the one-year statistic.", numeric: true, format: "integer", defaultVisible: false },
  { key: "spreadZScore1Y", label: "Spread Z-Score 1Y", group: "Relative Value", description: "Current spread minus trailing mean, divided by population standard deviation; requires at least 30 observations.", numeric: true, format: "number", defaultVisible: true },
  { key: "fittedValue", label: "Fitted Value", group: "Relative Value", description: "Value fitted by the active duration regression.", numeric: true, format: "number", defaultVisible: false },
  { key: "residual", label: "Residual", group: "Relative Value", description: "Observed value minus the active duration-regression fit.", numeric: true, format: "number", defaultVisible: false },
  { key: "relativeSignal", label: "Relative", group: "Relative Value", description: "Cheap when the regression residual is positive; rich when negative.", defaultVisible: true },
  { key: "yieldRate", label: "Valmer Yield", group: "Valuation & Quotes", description: "Current Valmer yield observation.", numeric: true, format: "percent", defaultVisible: true },
  { key: "spread", label: "Valmer Spread", group: "Valuation & Quotes", description: "Current Valmer SOBRETASA observation.", numeric: true, format: "percent", defaultVisible: true },
  { key: "previousYieldRate", label: "Previous Yield", group: "Valuation & Quotes", description: "Yield from the immediately preceding Valmer observation.", numeric: true, format: "percent", defaultVisible: false },
  { key: "previousSpread", label: "Previous Spread", group: "Valuation & Quotes", description: "Spread from the immediately preceding Valmer observation.", numeric: true, format: "percent", defaultVisible: false },
  { key: "yieldChangeBp", label: "Yield Δ 1D", group: "Valuation & Quotes", description: "Current yield minus previous observed yield, in basis points.", numeric: true, format: "signedBasisPoints", defaultVisible: true },
  { key: "spreadChangeBp", label: "Spread Δ 1D", group: "Valuation & Quotes", description: "Current spread minus previous observed spread, in basis points.", numeric: true, format: "signedBasisPoints", defaultVisible: true },
  { key: "bidYield", label: "Bid Yield", group: "Valuation & Quotes", description: "Valmer bid yield.", numeric: true, format: "percent", defaultVisible: false },
  { key: "askYield", label: "Ask Yield", group: "Valuation & Quotes", description: "Valmer ask yield.", numeric: true, format: "percent", defaultVisible: false },
  { key: "bidSpread", label: "Bid Spread", group: "Valuation & Quotes", description: "Valmer bid spread.", numeric: true, format: "percent", defaultVisible: false },
  { key: "askSpread", label: "Ask Spread", group: "Valuation & Quotes", description: "Valmer ask spread.", numeric: true, format: "percent", defaultVisible: false },
  { key: "postedBid", label: "Posted Bid", group: "Valuation & Quotes", description: "Valmer posted bid.", numeric: true, defaultVisible: false },
  { key: "postedAsk", label: "Posted Ask", group: "Valuation & Quotes", description: "Valmer posted ask.", numeric: true, defaultVisible: false },
  { key: "cleanPrice", label: "Clean Price", group: "Valuation & Quotes", description: "Current Valmer clean price.", numeric: true, defaultVisible: false },
  { key: "dirtyPrice", label: "Dirty Price", group: "Valuation & Quotes", description: "Current Valmer dirty price.", numeric: true, defaultVisible: false },
  { key: "theoreticalPrice", label: "Theoretical Price", group: "Valuation & Quotes", description: "Valmer theoretical price.", numeric: true, defaultVisible: false },
  { key: "accruedInterest", label: "Accrued Interest", group: "Carry & Coupon", description: "Current Valmer accrued interest.", numeric: true, defaultVisible: false },
  { key: "currentCoupon", label: "Current Coupon", group: "Carry & Coupon", description: "Current coupon supplied by Valmer as a decimal rate and displayed as a percentage.", numeric: true, format: "decimalPercent", defaultVisible: false },
  { key: "couponCarry30DBp", label: "30D Coupon Carry", group: "Carry & Coupon", description: "Current coupon × 30/365, expressed in basis points; excludes funding and roll-down.", numeric: true, format: "basisPoints", defaultVisible: true },
  { key: "couponFrequency", label: "Coupon Frequency", group: "Carry & Coupon", description: "Static Valmer coupon frequency.", defaultVisible: false },
  { key: "couponRate", label: "Coupon Rate", group: "Carry & Coupon", description: "Static Valmer coupon rate at issuance.", numeric: true, format: "percent", defaultVisible: false },
  { key: "couponRule", label: "Coupon Rule", group: "Carry & Coupon", description: "Static Valmer coupon rule.", defaultVisible: false },
  { key: "underlying", label: "Underlying", group: "Carry & Coupon", description: "Coupon reference supplied by Valmer.", defaultVisible: false },
  { key: "daysSinceCoupon", label: "Days Since Coupon", group: "Carry & Coupon", description: "Days elapsed since the previous coupon.", numeric: true, format: "integer", defaultVisible: false },
  { key: "couponsRemaining", label: "Coupons Remaining", group: "Carry & Coupon", description: "Remaining Valmer coupon count.", numeric: true, format: "integer", defaultVisible: false },
  { key: "couponsAtIssue", label: "Coupons at Issue", group: "Carry & Coupon", description: "Coupon count at issuance.", numeric: true, format: "integer", defaultVisible: false },
  { key: "duration", label: "Duration", group: "Risk", description: "Current Valmer duration.", numeric: true, defaultVisible: true },
  { key: "macaulayDuration", label: "Macaulay Duration", group: "Risk", description: "Current Valmer Macaulay duration.", numeric: true, defaultVisible: false },
  { key: "monetaryDuration", label: "Monetary Duration", group: "Risk", description: "Current Valmer monetary duration; not relabeled as DV01.", numeric: true, defaultVisible: false },
  { key: "convexity", label: "Convexity", group: "Risk", description: "Current Valmer convexity.", numeric: true, defaultVisible: false },
  { key: "sensitivity", label: "Sensitivity", group: "Risk", description: "Current Valmer sensitivity.", numeric: true, defaultVisible: false },
  { key: "valueAtRisk", label: "Value at Risk", group: "Risk", description: "Valmer value-at-risk field using source semantics.", numeric: true, defaultVisible: false },
  { key: "standardDeviation", label: "Standard Deviation", group: "Risk", description: "Valmer standard-deviation field using source semantics.", numeric: true, defaultVisible: false },
  { key: "volatility", label: "Volatility", group: "Risk", description: "Primary Valmer volatility field.", numeric: true, defaultVisible: false },
  { key: "volatilitySecondary", label: "Secondary Volatility", group: "Risk", description: "Secondary Valmer volatility field.", numeric: true, defaultVisible: false },
  { key: "liquidity", label: "Liquidity", group: "Risk", description: "Valmer liquidity value.", numeric: true, defaultVisible: false },
  { key: "dailyChangePct", label: "Daily Price Change", group: "Market & History", description: "Valmer daily price change percentage.", numeric: true, format: "signedPercent", defaultVisible: false },
  { key: "weeklyChangePct", label: "Weekly Price Change", group: "Market & History", description: "Valmer weekly price change percentage.", numeric: true, format: "signedPercent", defaultVisible: false },
  { key: "maxPrice12M", label: "Maximum Price 12M", group: "Market & History", description: "Valmer twelve-month maximum price.", numeric: true, defaultVisible: false },
  { key: "minPrice12M", label: "Minimum Price 12M", group: "Market & History", description: "Valmer twelve-month minimum price.", numeric: true, defaultVisible: false },
  { key: "maxPriceDate", label: "Maximum Price Date", group: "Market & History", description: "Date of the Valmer twelve-month maximum price.", format: "datetime", defaultVisible: false },
  { key: "minPriceDate", label: "Minimum Price Date", group: "Market & History", description: "Date of the Valmer twelve-month minimum price.", format: "datetime", defaultVisible: false },
  { key: "amountOutstanding", label: "Amount Outstanding", group: "Market & History", description: "Current amount outstanding supplied by Valmer.", numeric: true, defaultVisible: false },
  { key: "issuedAmount", label: "Issued Amount", group: "Market & History", description: "Original issued amount.", numeric: true, defaultVisible: false },
  { key: "faceValue", label: "Face Value", group: "Market & History", description: "Static Valmer face value.", numeric: true, defaultVisible: false },
  { key: "adjustedFaceValue", label: "Adjusted Face Value", group: "Market & History", description: "Current adjusted face value supplied by Valmer.", numeric: true, defaultVisible: false },
  { key: "issueDate", label: "Issue Date", group: "Market & History", description: "Contractual issue date.", format: "date", defaultVisible: false },
  { key: "issueTerm", label: "Issue Term", group: "Market & History", description: "Original issue term in days.", numeric: true, format: "integer", defaultVisible: false },
  { key: "marketability", label: "Marketability", group: "Market & History", description: "Valmer marketability label.", defaultVisible: false },
  { key: "marketEvent", label: "Market Event", group: "Market & History", description: "Valmer market-event marker.", defaultVisible: false },
  { key: "suspensionStatus", label: "Suspension Status", group: "Market & History", description: "Valmer suspension status.", defaultVisible: false },
  { key: "hrRating", label: "HR Rating", group: "Market & History", description: "Raw HR rating.", defaultVisible: false },
  { key: "fitchRating", label: "Fitch Rating", group: "Market & History", description: "Raw Fitch rating.", defaultVisible: false },
  { key: "spRating", label: "S&P Rating", group: "Market & History", description: "Raw S&P rating.", defaultVisible: false },
  { key: "moodysRating", label: "Moody's Rating", group: "Market & History", description: "Raw Moody's rating.", defaultVisible: false },
  { key: "previousValuationDate", label: "Previous Valuation", group: "Market & History", description: "Timestamp of the immediately preceding Valmer observation.", format: "datetime", defaultVisible: false },
  { key: "uhDate", label: "UH Date", group: "Market & History", description: "Vendor FECHA U.H. value.", format: "datetime", defaultVisible: false },
  { key: "valuationDate", label: "Valuation Date", group: "Market & History", description: "Current Valmer observation timestamp.", format: "datetime", defaultVisible: false },
  { key: "provider", label: "Provider", group: "Market & History", description: "Market-data provider for the row.", defaultVisible: false },
];

const COMPARISON_COLUMN_GROUPS: ComparisonColumnGroup[] = ["Identity", "Relative Value", "Valuation & Quotes", "Carry & Coupon", "Risk", "Market & History"];

function ComparisonTable({ rows, visibleColumns, sortKey, sortDirection, onSort, onOpenReferenceSpread, onOpenPortfolioHolders }: { rows: BondComparisonRow[]; visibleColumns: Set<ComparisonColumnKey>; sortKey: ComparisonColumnKey; sortDirection: "asc" | "desc"; onSort: (key: ComparisonColumnKey) => void; onOpenReferenceSpread: (row: BondComparisonRow) => void; onOpenPortfolioHolders: (row: BondComparisonRow) => void }) {
  const columns = useMemo(
    () => COMPARISON_COLUMNS.filter((column) => visibleColumns.has(column.key)),
    [visibleColumns],
  );
  const { theme, headerHeight, rowHeight } = useCommandCenterGridTheme();
  const assetColumnBindings = useMemo(
    () => Object.fromEntries(
      columns.flatMap((column) => column.assetIdentifierField
        ? [[column.key, column.assetIdentifierField]]
        : []),
    ),
    [columns],
  );
  const resolveCustomActions = useCallback(({
    field,
    row,
  }: AssetMenuActionContext<BondComparisonRow>) => {
    if (!isReferenceMBondColumn(field) || !row.referenceMBondIdentifier) return [];
    return [{
      id: "quick-spread",
      label: "Quick Spread",
      description: `${comparisonInstrumentLabel(row)} yield minus this M-Bond`,
      icon: ChartSpline,
      onSelect: () => onOpenReferenceSpread(row),
    }];
  }, [onOpenReferenceSpread]);
  const assetSecurityMenu = useAssetSecurityMenu<BondComparisonRow>(
    assetColumnBindings,
    resolveCustomActions,
  );
  const columnDefs = useMemo<ColDef<BondComparisonRow>[]>(
    () => columns.map((column) => ({
      field: column.key,
      headerName: column.label,
      headerTooltip: column.description,
      minWidth: column.key === "assetIdentifier" ? 190 : column.key === "portfolioHolderCount" ? 170 : 128,
      flex: column.key === "assetIdentifier" || column.key === "referenceMBond" ? 1.35 : 1,
      sortable: false,
      filter: column.numeric ? "agNumberColumnFilter" : "agTextColumnFilter",
      resizable: true,
      cellClass: [
        column.numeric ? "numeric" : "",
        column.assetIdentifierField ? "asset-identifier-cell" : "",
      ].filter(Boolean).join(" "),
      headerComponent: () => (
        <button
          className="bonds-sort-button comparison-grid-sort"
          data-active={sortKey === column.key}
          onClick={() => onSort(column.key)}
          title={column.description}
          type="button"
        >
          {column.label}{sortKey === column.key ? (sortDirection === "asc" ? " ↑" : " ↓") : ""}
        </button>
      ),
      tooltipValueGetter: ({ data }) => {
        if (data && isReferenceMBondColumn(column.key) && data.referenceMBondIdentifier) {
          return `${data.referenceMBondIdentifier}\nClick for Quick Spread, security analysis, history, or change.`;
        }
        if (!data || !column.assetIdentifierField) return column.description;
        const identifier = data[column.assetIdentifierField];
        return identifier
          ? `${String(identifier)}\nClick for security analysis, history, or change.`
          : column.description;
      },
      cellRenderer: (params: ICellRendererParams<BondComparisonRow>) => (
        params.data
          ? column.key === "portfolioHolderCount"
            ? <PortfolioHolderCountCell row={params.data} onOpen={onOpenPortfolioHolders} />
            : <ComparisonCell row={params.data} column={column} />
          : null
      ),
    })),
    [columns, onOpenPortfolioHolders, onSort, sortDirection, sortKey],
  );
  const gridHeight = Math.min(560, headerHeight + rows.length * rowHeight + 2);
  return (
    <div className="comparison-table-wrap comparison-grid" style={{ height: gridHeight }}>
      <AgGridReact<BondComparisonRow>
        theme={theme}
        rowData={rows}
        columnDefs={columnDefs}
        defaultColDef={{ suppressHeaderMenuButton: false }}
        animateRows={false}
        ensureDomOrder
        headerHeight={headerHeight}
        rowHeight={rowHeight}
        rowBuffer={10}
        tooltipShowDelay={180}
        onCellClicked={assetSecurityMenu.openMenu}
      />
    </div>
  );
}

function PortfolioHolderCountCell({ row, onOpen }: { row: BondComparisonRow; onOpen: (row: BondComparisonRow) => void }) {
  const count = row.portfolioHolderCount;
  if (count == null) return "—";
  if (count === 0) return <span className="portfolio-holder-none">No latest holding</span>;
  return (
    <button
      className="portfolio-holder-count"
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen(row);
      }}
      aria-label={`Show ${count} portfolio holders for ${row.assetIdentifier}`}
    >
      <BriefcaseBusiness size={13} /> {formatInteger(count)} portfolio{count === 1 ? "" : "s"}
    </button>
  );
}

function ComparisonCell({ row, column }: { row: BondComparisonRow; column: ComparisonColumn }) {
  const conditionalFormat = comparisonCellFormat(row, column.key);
  const value = row[column.key];
  const gaugeWidth = `${Math.round((conditionalFormat?.intensity ?? 0) * 50)}%`;
  if (column.render) return column.render(row);
  if (conditionalFormat?.direction && typeof value === "number") {
    return (
      <span
        className="comparison-gauge"
        data-tone={conditionalFormat.tone}
        data-direction={conditionalFormat.direction}
        style={{ "--comparison-gauge-width": gaugeWidth } as CSSProperties}
        title={conditionalFormat.title}
      >
        <span className="comparison-gauge-track" aria-hidden="true"><i /></span>
        <span className="comparison-gauge-value">{formatComparisonCell(value, column)}</span>
      </span>
    );
  }
  if (conditionalFormat) {
    return (
      <span className="comparison-status-cell" data-tone={conditionalFormat.tone} title={conditionalFormat.title}>
        {formatComparisonCell(value, column)}
      </span>
    );
  }
  return formatComparisonCell(value, column);
}

function isReferenceMBondColumn(field: string | undefined): boolean {
  return field === "referenceMBond" || field === "referenceMBondIdentifier";
}

function comparisonInstrumentLabel(row: BondComparisonRow): string {
  return [row.issuer, row.series].filter(Boolean).join(" ") || row.assetIdentifier;
}

function ColumnChooser({ visible, onChange }: { visible: Set<ComparisonColumnKey>; onChange: (value: Set<ComparisonColumnKey>) => void }) {
  return <details className="comparison-column-menu"><summary className="button secondary"><Columns3 size={14} /> Columns <b>{visible.size}</b></summary><div><header><button onClick={() => onChange(new Set(COMPARISON_COLUMNS.filter((column) => column.defaultVisible).map((column) => column.key)))}>Defaults</button><button onClick={() => onChange(new Set(COMPARISON_COLUMNS.map((column) => column.key)))}>Select all</button></header>{COMPARISON_COLUMN_GROUPS.map((group) => <section key={group}><strong>{group}</strong>{COMPARISON_COLUMNS.filter((column) => column.group === group).map((column) => <label title={column.description} key={column.key}><input type="checkbox" checked={visible.has(column.key)} onChange={() => { const next = new Set(visible); if (next.has(column.key)) next.delete(column.key); else next.add(column.key); onChange(next); }} /><span>{column.label}</span></label>)}</section>)}</div></details>;
}

function comparisonScatterOption(rows: BondComparisonScatterRow[], regression: ReturnType<typeof comparisonRegression>, axis: BondComparisonAxis, colorBy: BondComparisonColor, labels: boolean): EChartsCoreOption {
  const groupValue = (row: BondComparisonScatterRow) => ({ securityType: row.securityType, rateType: row.rateType, resetType: row.resetType, marketSegment: row.marketSegment })[colorBy];
  const groups = new Map<string, BondComparisonScatterRow[]>();
  rows.forEach((row) => groups.set(groupValue(row), [...(groups.get(groupValue(row)) ?? []), row]));
  const regressionLine = regression.status === "ready" && regression.xMin != null && regression.xMax != null && regression.slope != null && regression.intercept != null
    ? [[regression.xMin, regression.intercept + regression.slope * regression.xMin], [regression.xMax, regression.intercept + regression.slope * regression.xMax]]
    : [];
  return {
    animation: false,
    tooltip: { trigger: "item", formatter: (params: unknown) => { const value = (params as { data?: unknown[] }).data ?? []; return `<b>${String(value[2] ?? "")}</b><br/>Duration: ${formatNumber(Number(value[0]), 4)}<br/>${axis === "yield" ? "Yield" : "Spread"}: ${formatNumber(Number(value[1]), 4)}%<br/>Residual: ${formatNumber(Number(value[3]), 4)}`; } },
    legend: { type: "scroll", top: 0, left: 0, right: 0 },
    grid: { left: 68, right: 26, top: 54, bottom: 64, containLabel: true },
    xAxis: { type: "value", name: "Duration (years)", nameLocation: "middle", nameGap: 36, scale: true },
    yAxis: { type: "value", name: axis === "yield" ? "Yield (%)" : "Spread (%)", nameLocation: "middle", nameGap: 48, scale: true },
    dataZoom: [{ type: "inside", xAxisIndex: 0 }, { type: "slider", xAxisIndex: 0, height: 14, bottom: 10 }, { type: "inside", yAxisIndex: 0 }],
    series: [
      ...[...groups.entries()].map(([group, groupRows]) => ({ name: group, type: "scatter" as const, symbolSize: 8, emphasis: { focus: "series" as const }, label: { show: labels, position: "top" as const, fontSize: 8, formatter: (params: unknown) => String((params as { data?: unknown[] }).data?.[2] ?? "") }, data: groupRows.map((row) => [row.duration, row.value, row.instrumentLabel, row.residual, row.assetIdentifier]) })),
      { name: "Regression", type: "line", data: regressionLine, symbol: "none", silent: true, lineStyle: { width: 2, type: "dashed" } },
    ],
  };
}

function hasUniverseFilter(filters: ComparisonDraft): boolean {
  return [filters.securityTypes, filters.issuers, filters.currencies, filters.sectors, filters.ratings, filters.rateTypes, filters.resetTypes].some((values) => values.length > 0) && filters.minDays <= filters.maxDays;
}

function sortComparisonRows(rows: BondComparisonRow[], key: ComparisonColumnKey, direction: "asc" | "desc"): BondComparisonRow[] {
  const factor = direction === "asc" ? 1 : -1;
  return [...rows].sort((left, right) => { const a = left[key]; const b = right[key]; if (a == null || a === "") return 1; if (b == null || b === "") return -1; if (typeof a === "number" && typeof b === "number") return (a - b) * factor; return String(a).localeCompare(String(b)) * factor; });
}

function formatComparisonCell(value: string | number | null, column: ComparisonColumn): string {
  if (value == null || value === "") return "—";
  if (column.format === "date" || column.format === "datetime") return displayDate(String(value));
  if (typeof value !== "number") return value;
  if (column.format === "integer") return formatInteger(value);
  if (column.format === "signedBasisPoints") return `${value > 0 ? "+" : ""}${formatNumber(value, 2)} bp`;
  if (column.format === "basisPoints") return `${formatNumber(value, 2)} bp`;
  if (column.format === "decimalPercent") return `${formatNumber(value * 100, 4)}%`;
  if (column.format === "signedPercent") return `${value > 0 ? "+" : ""}${formatNumber(value, 4)}%`;
  if (column.format === "percent") return `${formatNumber(value, 4)}%`;
  return formatNumber(value, 4);
}

function downloadComparisonCsv(rows: BondComparisonRow[], visible: Set<ComparisonColumnKey>) {
  const columns = COMPARISON_COLUMNS.filter((column) => visible.has(column.key));
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const csv = [columns.map((column) => escape(column.label)).join(","), ...rows.map((row) => columns.map((column) => escape(row[column.key])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "bond-comparison.csv"; link.click(); URL.revokeObjectURL(url);
}

function comparisonCapabilityLabel(row: Record<string, unknown>): string {
  const capability = String(row.capability ?? "Capability");
  if (row.available_count == null || row.total_count == null) {
    return `${capability} · ${String(row.status ?? "unknown")}`;
  }
  const available = Number(row.available_count);
  const total = Number(row.total_count);
  if (Number.isFinite(available) && Number.isFinite(total) && total >= 0) {
    return `${capability} · ${formatInteger(available)} of ${formatInteger(total)}`;
  }
  return `${capability} · ${String(row.status ?? "unknown")}`;
}

function formatNumber(value: number | null, digits: number): string { return value == null || !Number.isFinite(value) ? "—" : new Intl.NumberFormat("en", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value); }
function formatInteger(value: number): string { return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(value); }
function displayDate(value: string): string { if (!value) return "Latest available date"; const parsed = new Date(`${value.slice(0, 10)}T00:00:00Z`); return Number.isNaN(parsed.valueOf()) ? "Latest available date" : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(parsed); }
