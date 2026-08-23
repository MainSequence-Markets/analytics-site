import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronRight,
  Download,
} from "lucide-react";
import { useMemo, useState } from "react";

import type {
  TiieMBondRelativeValueClass,
  TiieMBondRelativeValueRow,
} from "./tiie-m-bond-relative-value-model";

type SortKey = "remainingYears" | "bondYieldPercent" | "tiieRatePercent" | "spreadBp";
type SortDirection = "ascending" | "descending";

export function TiieMBondRelativeValueTable({
  rows,
  filename = "tiie-vs-m-bond-relative-value.csv",
}: {
  rows: TiieMBondRelativeValueRow[];
  filename?: string;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: "remainingYears",
    direction: "ascending",
  });
  const sortedRows = useMemo(
    () => [...rows].sort((left, right) => compareRows(left, right, sort.key, sort.direction)),
    [rows, sort],
  );
  const maximumAbsoluteSpread = useMemo(
    () => Math.max(1, ...rows.map((row) => Math.abs(row.spreadBp ?? 0))),
    [rows],
  );

  function updateSort(key: SortKey) {
    setSort((current) => ({
      key,
      direction: current.key === key && current.direction === "ascending"
        ? "descending"
        : "ascending",
    }));
  }

  function toggleRow(assetIdentifier: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(assetIdentifier)) next.delete(assetIdentifier);
      else next.add(assetIdentifier);
      return next;
    });
  }

  function exportRows() {
    const csv = relativeValueCsv(sortedRows);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="tiie-rv-table-shell">
      <div className="tiie-rv-table-key">
        <span><i data-tone="cheap" /> Cheap: M-Bond yield is above matched TIIE</span>
        <span><i data-tone="rich" /> Rich: M-Bond yield is below matched TIIE</span>
        <span><i data-tone="on_curve" /> On TIIE: within 0.5 bp</span>
        <small>Spread = M-Bond yield - maturity-matched TIIE</small>
        <button
          type="button"
          className="tiie-rv-table-export"
          aria-label="Export relative-value table"
          title="Export CSV"
          onClick={exportRows}
        >
          <Download size={14} aria-hidden="true" />
        </button>
      </div>

      <div className="tiie-rv-table-scroll">
        <table className="tiie-rv-table">
          <thead>
            <tr className="tiie-rv-table-groups">
              <th rowSpan={2} aria-label="Expand row" />
              <th colSpan={3}>Security</th>
              <th colSpan={2}>Market Levels</th>
              <th colSpan={2}>Relative Value</th>
            </tr>
            <tr>
              <SortableHeader
                label="Term"
                sortKey="remainingYears"
                activeSort={sort}
                onSort={updateSort}
              />
              <th>M-Bond</th>
              <th>Maturity</th>
              <SortableHeader
                label="M-Bond Yield"
                unit="%"
                sortKey="bondYieldPercent"
                activeSort={sort}
                onSort={updateSort}
                numeric
              />
              <SortableHeader
                label="Matched TIIE"
                unit="%"
                sortKey="tiieRatePercent"
                activeSort={sort}
                onSort={updateSort}
                numeric
              />
              <SortableHeader
                label="Spread"
                unit="bp"
                sortKey="spreadBp"
                activeSort={sort}
                onSort={updateSort}
                numeric
              />
              <th>View</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => {
              const open = expanded.has(row.assetIdentifier);
              return (
                <RelativeValueTableRows
                  key={row.assetIdentifier}
                  row={row}
                  open={open}
                  maximumAbsoluteSpread={maximumAbsoluteSpread}
                  onToggle={() => toggleRow(row.assetIdentifier)}
                />
              );
            })}
          </tbody>
        </table>
        {sortedRows.length === 0 && (
          <div className="tiie-rv-table-empty">No M-Bonds match the current display filters.</div>
        )}
      </div>
    </div>
  );
}

function RelativeValueTableRows({
  row,
  open,
  maximumAbsoluteSpread,
  onToggle,
}: {
  row: TiieMBondRelativeValueRow;
  open: boolean;
  maximumAbsoluteSpread: number;
  onToggle: () => void;
}) {
  const tone = row.relativeValue;
  const gaugeWidth = row.spreadBp == null
    ? 0
    : Math.max(3, Math.min(50, (Math.abs(row.spreadBp) / maximumAbsoluteSpread) * 50));

  return (
    <>
      <tr className="tiie-rv-table-row" data-tone={tone} data-expanded={open}>
        <td className="tiie-rv-expand-cell">
          <button
            type="button"
            aria-label={`${open ? "Collapse" : "Expand"} ${row.assetIdentifier}`}
            aria-expanded={open}
            onClick={onToggle}
          >
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </td>
        <td className="tiie-rv-term-cell">
          <strong>{formatNumber(row.remainingYears, row.remainingYears < 2 ? 1 : 0)}Y</strong>
          <small>{formatInteger(row.remainingDays)}d</small>
        </td>
        <td className="tiie-rv-security-cell">
          <strong>{row.assetIdentifier}</strong>
          <small title={row.name}>{row.name}</small>
        </td>
        <td className="tiie-rv-maturity-cell">
          <strong>{displayDate(row.maturityDate)}</strong>
          <small>Series {row.series || "-"}</small>
        </td>
        <td className="tiie-rv-rate-cell">
          <strong>{formatPercent(row.bondYieldPercent)}</strong>
          <small>Valmer yield</small>
        </td>
        <td className="tiie-rv-rate-cell">
          <strong>{formatPercent(row.tiieRatePercent)}</strong>
          <small>{row.tiieRatePercent == null ? "Outside curve range" : "Linear maturity match"}</small>
        </td>
        <td>
          <div
            className="tiie-rv-spread-gauge"
            data-tone={tone}
            data-direction={(row.spreadBp ?? 0) >= 0 ? "positive" : "negative"}
            style={{ "--tiie-rv-gauge-width": `${gaugeWidth}%` } as React.CSSProperties}
          >
            <span className="tiie-rv-spread-track" aria-hidden="true"><i /></span>
            <strong>{formatSignedBasisPoints(row.spreadBp)}</strong>
          </div>
        </td>
        <td>
          <span className="tiie-rv-view" data-tone={tone}>
            <i aria-hidden="true" />
            <span>
              <strong>{classificationLabel(tone)}</strong>
              <small>{statusLabel(row.status)}</small>
            </span>
          </span>
        </td>
      </tr>
      {open && (
        <tr className="tiie-rv-detail-row">
          <td colSpan={8}>
            <div className="tiie-rv-detail-grid">
              <DetailBlock
                label="TIIE interpolation"
                value={curveBracket(row)}
                note="Linear in maturity; no extrapolation"
              />
              <DetailBlock
                label="Valmer prices"
                value={`Clean ${formatNumberOrDash(row.cleanPrice, 6)} · Dirty ${formatNumberOrDash(row.dirtyPrice, 6)}`}
                note={`Observation ${displayDate(row.valuationDate)}`}
              />
              <DetailBlock
                label="Risk snapshot"
                value={`Duration ${formatNumberOrDash(row.duration, 4)}`}
                note={`Liquidity ${formatNumberOrDash(row.liquidity, 4)}`}
              />
              <DetailBlock
                label="Method status"
                value={statusLabel(row.status)}
                note="Server-calculated current snapshot"
              />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function SortableHeader({
  label,
  unit,
  sortKey,
  activeSort,
  onSort,
  numeric = false,
}: {
  label: string;
  unit?: string;
  sortKey: SortKey;
  activeSort: { key: SortKey; direction: SortDirection };
  onSort: (key: SortKey) => void;
  numeric?: boolean;
}) {
  const active = activeSort.key === sortKey;
  const SortIcon = !active
    ? ArrowUpDown
    : activeSort.direction === "ascending" ? ArrowUp : ArrowDown;
  return (
    <th className={numeric ? "is-numeric" : undefined} aria-sort={active ? activeSort.direction : "none"}>
      <button type="button" onClick={() => onSort(sortKey)} aria-label={`Sort by ${label}`}>
        <span>{label}{unit && <small>{unit}</small>}</span>
        <SortIcon size={12} aria-hidden="true" />
      </button>
    </th>
  );
}

function DetailBlock({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function compareRows(
  left: TiieMBondRelativeValueRow,
  right: TiieMBondRelativeValueRow,
  key: SortKey,
  direction: SortDirection,
): number {
  const leftValue = left[key];
  const rightValue = right[key];
  const leftNumber = typeof leftValue === "number" ? leftValue : Number.POSITIVE_INFINITY;
  const rightNumber = typeof rightValue === "number" ? rightValue : Number.POSITIVE_INFINITY;
  const comparison = leftNumber - rightNumber || left.remainingDays - right.remainingDays;
  return direction === "ascending" ? comparison : -comparison;
}

function curveBracket(row: TiieMBondRelativeValueRow): string {
  if (!row.lowerCurveTenor && !row.upperCurveTenor) return "Outside observed curve range";
  const lower = `${row.lowerCurveTenor || "-"}${row.lowerCurveDays == null ? "" : ` (${formatInteger(row.lowerCurveDays)}d)`}`;
  const upper = `${row.upperCurveTenor || "-"}${row.upperCurveDays == null ? "" : ` (${formatInteger(row.upperCurveDays)}d)`}`;
  return lower === upper ? lower : `${lower} -> ${upper}`;
}

function classificationLabel(value: TiieMBondRelativeValueClass): string {
  if (value === "cheap") return "Cheap to TIIE";
  if (value === "rich") return "Rich to TIIE";
  if (value === "on_curve") return "On TIIE";
  return "Unranked";
}

function statusLabel(value: string): string {
  if (value === "ranked") return "Inside observed range";
  if (value === "outside_curve_range") return "Outside curve range";
  return value ? value.replaceAll("_", " ") : "Status unavailable";
}

function displayDate(value: string): string {
  if (!value) return "-";
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
}

function formatPercent(value: number | null): string {
  return value == null ? "-" : `${formatNumber(value, 4)}%`;
}

function formatSignedBasisPoints(value: number | null): string {
  if (value == null) return "-";
  return `${value > 0 ? "+" : ""}${formatNumber(value, 2)} bp`;
}

function formatNumberOrDash(value: number | null, digits: number): string {
  return value == null ? "-" : formatNumber(value, digits);
}

function formatInteger(value: number): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value);
}

function formatNumber(value: number, digits: number): string {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function relativeValueCsv(rows: TiieMBondRelativeValueRow[]): string {
  const headers = [
    "asset_identifier", "series", "name", "maturity_date", "remaining_days", "remaining_years",
    "bond_yield_percent", "tiie_rate_percent", "bond_minus_tiie_bp", "relative_value", "status",
    "lower_curve_tenor", "lower_curve_days", "upper_curve_tenor", "upper_curve_days", "clean_price",
    "dirty_price", "duration", "liquidity", "valuation_date",
  ];
  const values = rows.map((row) => [
    row.assetIdentifier, row.series, row.name, row.maturityDate, row.remainingDays, row.remainingYears,
    row.bondYieldPercent, row.tiieRatePercent, row.spreadBp, row.relativeValue, row.status,
    row.lowerCurveTenor, row.lowerCurveDays, row.upperCurveTenor, row.upperCurveDays, row.cleanPrice,
    row.dirtyPrice, row.duration, row.liquidity, row.valuationDate,
  ]);
  return [headers, ...values]
    .map((line) => line.map(csvCell).join(","))
    .join("\n");
}

function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
