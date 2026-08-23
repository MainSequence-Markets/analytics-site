import { z } from "zod";

import { TabularFrameSchema, type TabularFrame } from "@/lib/api/types";

export const BondFiltersSchema = z.object({
  providers: z.array(z.literal("valmer")),
  valuation_dates: z.array(z.string()),
  selected_valuation_date: z.string(),
  security_types: z.array(z.string()),
  issuers: z.array(z.string()),
  series: z.array(z.string()),
  instrument_count: z.number(),
});

export const BondHistoryResponseSchema = z.object({
  status: z.literal("ready"),
  instrument: z.object({
    asset_identifier: z.string(),
    security_type: z.string().nullable().optional(),
    issuer: z.string().nullable().optional(),
    series: z.string().nullable().optional(),
    name: z.string().nullable().optional(),
  }),
  metric: z.enum(["yield", "spread"]),
  period: z.enum(["1m", "3m", "6m", "1y", "all"]),
  series: TabularFrameSchema,
  statistics: TabularFrameSchema,
  source_status: TabularFrameSchema,
});

export type BondFilters = z.infer<typeof BondFiltersSchema>;
export type BondHistoryResponse = z.infer<typeof BondHistoryResponseSchema>;
export type BondHistoryMetric = "yield" | "spread";
export type BondHistoryPeriod = "1m" | "3m" | "6m" | "1y" | "all";
export type BondSortField =
  | "instrument"
  | "issuer"
  | "series"
  | "name"
  | "rating"
  | "spread"
  | "yield_rate"
  | "clean_price"
  | "dirty_price"
  | "duration"
  | "maturity_date"
  | "liquidity";

export type BondRow = {
  assetUid: string;
  assetIdentifier: string;
  securityType: string;
  issuer: string;
  series: string;
  name: string;
  rating: string | null;
  ratingAgency: string | null;
  spread: number | null;
  yieldRate: number | null;
  cleanPrice: number | null;
  dirtyPrice: number | null;
  duration: number | null;
  maturityDate: string | null;
  liquidity: number | null;
};

export type BondPage = {
  page: number;
  pageSize: number;
  totalRows: number;
  totalPages: number;
  valuationDate: string;
};

export function bondRows(frame: TabularFrame | undefined): BondRow[] {
  if (!frame) return [];
  return frame.rows.map((row) => ({
    assetUid: asString(row.asset_uid),
    assetIdentifier: asString(row.asset_identifier),
    securityType: asString(row.security_type),
    issuer: asString(row.issuer),
    series: asString(row.series),
    name: asString(row.name) || asString(row.asset_identifier),
    rating: asNullableString(row.rating),
    ratingAgency: asNullableString(row.rating_agency),
    spread: asNullableNumber(row.spread),
    yieldRate: asNullableNumber(row.yield_rate),
    cleanPrice: asNullableNumber(row.clean_price),
    dirtyPrice: asNullableNumber(row.dirty_price),
    duration: asNullableNumber(row.duration),
    maturityDate: asNullableString(row.maturity_date),
    liquidity: asNullableNumber(row.liquidity),
  }));
}

export function bondPage(frame: TabularFrame | undefined): BondPage {
  const context = sourceContext(frame);
  return {
    page: positiveInteger(context.page, 1),
    pageSize: positiveInteger(context.page_size, 25),
    totalRows: nonNegativeInteger(context.total_rows),
    totalPages: positiveInteger(context.total_pages, 1),
    valuationDate: asString(context.valuation_date),
  };
}

export function historyStatistics(response: BondHistoryResponse | undefined) {
  const row = response?.statistics?.rows?.[0] ?? {};
  return {
    current: asNullableNumber(row.current),
    mean: asNullableNumber(row.mean),
    minimum: asNullableNumber(row.minimum),
    maximum: asNullableNumber(row.maximum),
    observationCount: nonNegativeInteger(row.observation_count),
    availableMarketDates: nonNegativeInteger(row.available_market_dates),
    missingObservations: nonNegativeInteger(row.missing_observations),
    coveragePct: asNullableNumber(row.coverage_pct),
  };
}

function sourceContext(frame: TabularFrame | undefined): Record<string, unknown> {
  const source = frame?.source;
  const context = source && typeof source === "object" ? source.context : null;
  return context && typeof context === "object" && !Array.isArray(context)
    ? context as Record<string, unknown>
    : {};
}

function asString(value: unknown): string {
  return value == null ? "" : String(value);
}

function asNullableString(value: unknown): string | null {
  const normalized = asString(value).trim();
  return normalized || null;
}

function asNullableNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function positiveInteger(value: unknown, fallback: number): number {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

function nonNegativeInteger(value: unknown): number {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : 0;
}
