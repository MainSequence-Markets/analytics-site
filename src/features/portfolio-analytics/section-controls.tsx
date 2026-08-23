import { SlidersHorizontal } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";

import type { PortfolioSnapshotOptions } from "@/features/portfolio-analytics/api";
import type { PortfolioSnapshotSection } from "@/lib/api/types";

type ControlsProps = {
  value: PortfolioSnapshotOptions;
  onApply: (value: PortfolioSnapshotOptions) => void;
};

export function PortfolioSectionControls({
  section,
  value,
  onApply,
}: ControlsProps & { section: PortfolioSnapshotSection }) {
  if (section === "performance") return <PerformanceControls value={value} onApply={onApply} />;
  if (section === "exposures") return <ExposureControls value={value} onApply={onApply} />;
  if (section === "relative") return <RelativeControls value={value} onApply={onApply} />;
  return null;
}

function PerformanceControls({ value, onApply }: ControlsProps) {
  const [start, setStart] = useState(value.value_start ?? "");
  const [end, setEnd] = useState(value.value_end ?? "");
  const [rowLimit, setRowLimit] = useState(value.value_row_limit ?? 5000);
  return (
    <ControlForm
      title="Performance controls"
      note="History bounds and row budget affect only this page."
      onSubmit={() =>
        onApply({
          value_start: start || null,
          value_end: end || null,
          value_row_limit: boundedInteger(rowLimit, 1, 100_000, 5000),
        })
      }
    >
      <DateField label="Start date" value={start} onChange={setStart} />
      <DateField label="End date" value={end} onChange={setEnd} />
      <NumberField
        label="Maximum observations"
        min={1}
        max={100_000}
        value={rowLimit}
        onChange={setRowLimit}
      />
    </ControlForm>
  );
}

function ExposureControls({ value, onApply }: ControlsProps) {
  const [tokens, setTokens] = useState((value.tokens ?? []).join(", "));
  const [matchMode, setMatchMode] = useState(value.match_mode ?? "contains");
  const [includeOthers, setIncludeOthers] = useState(value.include_others ?? true);
  const [caseInsensitive, setCaseInsensitive] = useState(value.case_insensitive ?? true);
  const [bucketDays, setBucketDays] = useState((value.bucket_days ?? []).join(", "));
  const [maturityCutoff, setMaturityCutoff] = useState(value.value_end ?? "");
  const [valuationDate, setValuationDate] = useState(value.valuation_date ?? "");
  return (
    <ControlForm
      title="Exposure controls"
      note="Token matching and maturity bucketing affect only exposure analytics."
      onSubmit={() =>
        onApply({
          include_asset_detail: true,
          tokens: splitStrings(tokens),
          match_mode: matchMode,
          case_insensitive: caseInsensitive,
          include_others: includeOthers,
          bucket_days: splitPositiveIntegers(bucketDays, [365, 730, 1825, 3650, 7300]),
          value_end: maturityCutoff || null,
          valuation_date: valuationDate || null,
        })
      }
    >
      <label className="field">
        Exposure tokens
        <input className="input" value={tokens} onChange={(event) => setTokens(event.target.value)} />
      </label>
      <label className="field">
        Token match
        <select
          className="select"
          value={matchMode}
          onChange={(event) =>
            setMatchMode(
              event.target.value as NonNullable<PortfolioSnapshotOptions["match_mode"]>,
            )
          }
        >
          <option value="contains">Contains</option>
          <option value="delimited">Delimited token</option>
          <option value="prefix">Prefix</option>
          <option value="regex">Regular expression</option>
        </select>
      </label>
      <label className="field">
        Maturity bucket cutoffs (days)
        <input
          className="input"
          value={bucketDays}
          onChange={(event) => setBucketDays(event.target.value)}
        />
      </label>
      <DateField label="Maturity data cutoff" value={maturityCutoff} onChange={setMaturityCutoff} />
      <DateField label="Bucket valuation date" value={valuationDate} onChange={setValuationDate} />
      <CheckboxField label="Case-insensitive matching" checked={caseInsensitive} onChange={setCaseInsensitive} />
      <CheckboxField label="Include unmatched as Other" checked={includeOthers} onChange={setIncludeOthers} />
    </ControlForm>
  );
}

function RelativeControls({ value, onApply }: ControlsProps) {
  const [start, setStart] = useState(value.value_start ?? "");
  const [end, setEnd] = useState(value.value_end ?? "");
  const [rowLimit, setRowLimit] = useState(value.value_row_limit ?? 5000);
  const [windows, setWindows] = useState((value.windows ?? []).join(", "));
  const [topN, setTopN] = useState(value.top_n ?? 3);
  const [correlationMode, setCorrelationMode] = useState(
    value.correlation_mode ?? "prices",
  );
  const [minPeriods, setMinPeriods] = useState(value.correlation_min_periods ?? 20);
  return (
    <ControlForm
      title="Relative-analysis controls"
      note="Rolling windows and correlation parameters affect only this page."
      onSubmit={() =>
        onApply({
          value_start: start || null,
          value_end: end || null,
          value_row_limit: boundedInteger(rowLimit, 1, 100_000, 5000),
          windows: splitPositiveIntegers(windows, [21, 63, 126]),
          top_n: boundedInteger(topN, 1, 25, 3),
          correlation_mode: correlationMode,
          correlation_min_periods: boundedInteger(minPeriods, 2, 1000, 20),
          correlation_shape: "long",
        })
      }
    >
      <DateField label="Start date" value={start} onChange={setStart} />
      <DateField label="End date" value={end} onChange={setEnd} />
      <NumberField label="Maximum observations" min={1} max={100_000} value={rowLimit} onChange={setRowLimit} />
      <label className="field">
        Rolling windows (observations)
        <input className="input" value={windows} onChange={(event) => setWindows(event.target.value)} />
      </label>
      <NumberField label="Leaders per window" min={1} max={25} value={topN} onChange={setTopN} />
      <label className="field">
        Correlation input
        <select
          className="select"
          value={correlationMode}
          onChange={(event) =>
            setCorrelationMode(
              event.target.value as NonNullable<
                PortfolioSnapshotOptions["correlation_mode"]
              >,
            )
          }
        >
          <option value="prices">Portfolio values</option>
          <option value="returns">Returns</option>
          <option value="corr">Precomputed correlation</option>
        </select>
      </label>
      <NumberField label="Minimum paired periods" min={2} max={1000} value={minPeriods} onChange={setMinPeriods} />
    </ControlForm>
  );
}

function ControlForm({
  title,
  note,
  children,
  onSubmit,
}: {
  title: string;
  note: string;
  children: ReactNode;
  onSubmit: () => void;
}) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <form className="panel command-center-theme-surface page-controls" onSubmit={submit}>
      <div className="panel-header">
        <div>
          <div className="panel-title">{title}</div>
          <div className="panel-note">{note}</div>
        </div>
        <button className="button secondary" type="submit">
          <SlidersHorizontal size={14} /> Apply
        </button>
      </div>
      <div className="form-grid">{children}</div>
    </form>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      {label}
      <input className="input" type="date" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="field">
      {label}
      <input
        className="input"
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function CheckboxField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="field checkbox-field">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function splitStrings(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function splitPositiveIntegers(value: string, fallback: number[]): number[] {
  const parsed = splitStrings(value)
    .map(Number)
    .filter((item) => Number.isInteger(item) && item > 0);
  return parsed.length ? [...new Set(parsed)].sort((left, right) => left - right) : fallback;
}

function boundedInteger(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}
