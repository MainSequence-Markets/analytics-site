import { z } from "zod";

import { TabularFrameSchema, type TabularFrame } from "@/lib/api/types";

export const BondComparisonFiltersSchema = z.object({
  providers: z.array(z.literal("valmer")),
  valuation_dates: z.array(z.string()),
  selected_valuation_date: z.string(),
  security_types: z.array(z.string()),
  issuers: z.array(z.string()),
  currencies: z.array(z.string()),
  sectors: z.array(z.string()),
  ratings: z.array(z.string()),
  rate_types: z.array(z.enum(["Fixed", "Floating"])),
  reset_types: z.array(z.string()),
  min_days: z.number(),
  max_days: z.number(),
  instrument_count: z.number(),
  unavailable_filters: z.array(z.string()),
});

export const BondComparisonResponseSchema = z.object({
  status: z.literal("ready"),
  provider: z.literal("valmer"),
  valuation_date: z.string(),
  axis: z.enum(["yield", "spread"]),
  instruments: TabularFrameSchema,
  scatter: TabularFrameSchema,
  regression: TabularFrameSchema,
  source_status: TabularFrameSchema,
});

export type BondComparisonFilters = z.infer<typeof BondComparisonFiltersSchema>;
export type BondComparisonResponse = z.infer<typeof BondComparisonResponseSchema>;
export type BondComparisonAxis = "yield" | "spread";
export type BondComparisonColor =
  | "securityType"
  | "rateType"
  | "resetType"
  | "marketSegment";

export type BondComparisonRow = {
  assetUid: string;
  assetIdentifier: string;
  securityType: string;
  issuer: string;
  series: string;
  name: string;
  sector: string;
  currency: string;
  rateType: string;
  resetType: string;
  marketSegment: string;
  rating: string;
  ratingAgency: string;
  maturityDate: string;
  daysToMaturity: number | null;
  issueDate: string;
  issueTerm: number | null;
  issuedAmount: number | null;
  faceValue: number | null;
  underlying: string;
  couponFrequency: string;
  couponRate: number | null;
  couponRule: string;
  couponsAtIssue: number | null;
  referenceMBond: string;
  referenceMBondIdentifier: string;
  referenceMBondYield: number | null;
  yieldVsReferenceBp: number | null;
  placementYield: number | null;
  placementSpread: number | null;
  yieldRate: number | null;
  spread: number | null;
  previousYieldRate: number | null;
  previousSpread: number | null;
  yieldChangeBp: number | null;
  spreadChangeBp: number | null;
  yieldVsPlacementBp: number | null;
  spreadVsPlacementBp: number | null;
  spreadMean1Y: number | null;
  spreadStd1Y: number | null;
  spreadObservations1Y: number | null;
  spreadZScore1Y: number | null;
  bidYield: number | null;
  askYield: number | null;
  bidSpread: number | null;
  askSpread: number | null;
  postedBid: number | null;
  postedAsk: number | null;
  cleanPrice: number | null;
  dirtyPrice: number | null;
  theoreticalPrice: number | null;
  accruedInterest: number | null;
  currentCoupon: number | null;
  couponCarry30DBp: number | null;
  amountOutstanding: number | null;
  daysSinceCoupon: number | null;
  couponsRemaining: number | null;
  dailyChangePct: number | null;
  weeklyChangePct: number | null;
  maxPrice12M: number | null;
  minPrice12M: number | null;
  maxPriceDate: string;
  minPriceDate: string;
  duration: number | null;
  macaulayDuration: number | null;
  monetaryDuration: number | null;
  convexity: number | null;
  sensitivity: number | null;
  valueAtRisk: number | null;
  standardDeviation: number | null;
  volatility: number | null;
  volatilitySecondary: number | null;
  liquidity: number | null;
  marketability: string;
  marketEvent: string;
  suspensionStatus: string;
  adjustedFaceValue: number | null;
  hrRating: string;
  fitchRating: string;
  spRating: string;
  moodysRating: string;
  fittedValue: number | null;
  residual: number | null;
  relativeSignal: string;
  previousValuationDate: string;
  uhDate: string;
  valuationDate: string;
  provider: string;
  portfolioNames: string;
  groupNames: string;
  portfolioCount: number | null;
  groupCount: number | null;
  portfolioHolderCount: number | null;
};

export type BondComparisonCellFormat = {
  tone: "favorable" | "adverse" | "watch";
  intensity: number;
  title: string;
  direction?: "negative" | "positive";
};

export type BondComparisonScatterRow = {
  assetIdentifier: string;
  instrumentLabel: string;
  duration: number;
  value: number;
  fittedValue: number | null;
  residual: number | null;
  relativeSignal: string;
  securityType: string;
  issuer: string;
  rateType: string;
  resetType: string;
  marketSegment: string;
  rating: string;
};

export type BondComparisonRegression = {
  status: string;
  intercept: number | null;
  slope: number | null;
  rSquared: number | null;
  observationCount: number;
  xMin: number | null;
  xMax: number | null;
};

export function comparisonRows(frame?: TabularFrame | null): BondComparisonRow[] {
  return (frame?.rows ?? []).map((row) => ({
    assetUid: text(row.asset_uid),
    assetIdentifier: text(row.asset_identifier),
    securityType: text(row.security_type),
    issuer: text(row.issuer),
    series: text(row.series),
    name: text(row.name),
    sector: text(row.sector),
    currency: text(row.currency),
    rateType: text(row.rate_type),
    resetType: text(row.reset_type),
    marketSegment: text(row.market_segment),
    rating: text(row.rating),
    ratingAgency: text(row.rating_agency),
    maturityDate: text(row.maturity_date),
    daysToMaturity: numeric(row.days_to_maturity),
    issueDate: text(row.issue_date),
    issueTerm: numeric(row.issue_term),
    issuedAmount: numeric(row.issued_amount),
    faceValue: numeric(row.face_value),
    underlying: text(row.underlying),
    couponFrequency: text(row.coupon_frequency),
    couponRate: numeric(row.coupon_rate),
    couponRule: text(row.coupon_rule),
    couponsAtIssue: numeric(row.coupons_at_issue),
    referenceMBond: text(row.reference_m_bond),
    referenceMBondIdentifier: text(row.reference_m_bond_identifier),
    referenceMBondYield: numeric(row.reference_m_bond_yield),
    yieldVsReferenceBp: numeric(row.yield_vs_reference_bp),
    placementYield: numeric(row.placement_yield),
    placementSpread: numeric(row.placement_spread),
    yieldRate: numeric(row.yield_rate),
    spread: numeric(row.spread),
    previousYieldRate: numeric(row.previous_yield_rate),
    previousSpread: numeric(row.previous_spread),
    yieldChangeBp: numeric(row.yield_change_bp),
    spreadChangeBp: numeric(row.spread_change_bp),
    yieldVsPlacementBp: numeric(row.yield_vs_placement_bp),
    spreadVsPlacementBp: numeric(row.spread_vs_placement_bp),
    spreadMean1Y: numeric(row.spread_mean_1y),
    spreadStd1Y: numeric(row.spread_std_1y),
    spreadObservations1Y: numeric(row.spread_observations_1y),
    spreadZScore1Y: numeric(row.spread_z_score_1y),
    bidYield: numeric(row.bid_yield),
    askYield: numeric(row.ask_yield),
    bidSpread: numeric(row.bid_spread),
    askSpread: numeric(row.ask_spread),
    postedBid: numeric(row.posted_bid),
    postedAsk: numeric(row.posted_ask),
    cleanPrice: numeric(row.clean_price),
    dirtyPrice: numeric(row.dirty_price),
    theoreticalPrice: numeric(row.theoretical_price),
    accruedInterest: numeric(row.accrued_interest),
    currentCoupon: numeric(row.current_coupon),
    couponCarry30DBp: numeric(row.coupon_carry_30d_bp),
    amountOutstanding: numeric(row.amount_outstanding),
    daysSinceCoupon: numeric(row.days_since_coupon),
    couponsRemaining: numeric(row.coupons_remaining),
    dailyChangePct: numeric(row.daily_change_pct),
    weeklyChangePct: numeric(row.weekly_change_pct),
    maxPrice12M: numeric(row.max_price_12m),
    minPrice12M: numeric(row.min_price_12m),
    maxPriceDate: text(row.max_price_date),
    minPriceDate: text(row.min_price_date),
    duration: numeric(row.duration),
    macaulayDuration: numeric(row.macaulay_duration),
    monetaryDuration: numeric(row.monetary_duration),
    convexity: numeric(row.convexity),
    sensitivity: numeric(row.sensitivity),
    valueAtRisk: numeric(row.value_at_risk),
    standardDeviation: numeric(row.standard_deviation),
    volatility: numeric(row.volatility),
    volatilitySecondary: numeric(row.volatility_secondary),
    liquidity: numeric(row.liquidity),
    marketability: text(row.marketability),
    marketEvent: text(row.market_event),
    suspensionStatus: text(row.suspension_status),
    adjustedFaceValue: numeric(row.adjusted_face_value),
    hrRating: text(row.hr_rating),
    fitchRating: text(row.fitch_rating),
    spRating: text(row.sp_rating),
    moodysRating: text(row.moodys_rating),
    fittedValue: numeric(row.fitted_value),
    residual: numeric(row.residual),
    relativeSignal: text(row.relative_signal),
    previousValuationDate: text(row.previous_valuation_date),
    uhDate: text(row.uh_date),
    valuationDate: text(row.valuation_date),
    provider: text(row.provider),
    portfolioNames: text(row.portfolio_names),
    groupNames: text(row.group_names),
    portfolioCount: numeric(row.portfolio_count),
    groupCount: numeric(row.group_count),
    portfolioHolderCount: null,
  }));
}

export function comparisonScatterRows(
  frame?: TabularFrame | null,
): BondComparisonScatterRow[] {
  return (frame?.rows ?? []).flatMap((row) => {
    const duration = numeric(row.duration);
    const value = numeric(row.value);
    if (duration == null || value == null) return [];
    return [{
      assetIdentifier: text(row.asset_identifier),
      instrumentLabel: text(row.instrument_label) || text(row.asset_identifier),
      duration,
      value,
      fittedValue: numeric(row.fitted_value),
      residual: numeric(row.residual),
      relativeSignal: text(row.relative_signal),
      securityType: text(row.security_type) || "Unspecified",
      issuer: text(row.issuer) || "Unspecified",
      rateType: text(row.rate_type) || "Unspecified",
      resetType: text(row.reset_type) || "Unspecified",
      marketSegment: text(row.market_segment) || "Unspecified",
      rating: text(row.rating),
    }];
  });
}

export function comparisonRegression(
  frame?: TabularFrame | null,
): BondComparisonRegression {
  const row = frame?.rows[0] ?? {};
  return {
    status: text(row.status),
    intercept: numeric(row.intercept),
    slope: numeric(row.slope),
    rSquared: numeric(row.r_squared),
    observationCount: numeric(row.observation_count) ?? 0,
    xMin: numeric(row.x_min),
    xMax: numeric(row.x_max),
  };
}

export function comparisonCellFormat(
  row: BondComparisonRow,
  key: keyof BondComparisonRow,
): BondComparisonCellFormat | null {
  switch (key) {
    case "yieldChangeBp":
      return inverseMoveFormat(row.yieldChangeBp, 25, "Yield", "lower", "higher");
    case "spreadChangeBp":
      return inverseMoveFormat(row.spreadChangeBp, 25, "Spread", "tighter", "wider");
    case "yieldVsPlacementBp":
      return inverseMoveFormat(row.yieldVsPlacementBp, 100, "Yield versus placement", "lower", "higher");
    case "spreadVsPlacementBp":
      return inverseMoveFormat(row.spreadVsPlacementBp, 100, "Spread versus placement", "tighter", "wider");
    case "spreadZScore1Y":
      return spreadZScoreFormat(row.spreadZScore1Y);
    case "residual":
      return cheapRichFormat(row.residual, 0.5, "Regression residual");
    case "relativeSignal":
      return relativeSignalFormat(row.relativeSignal);
    case "couponCarry30DBp":
      return directMoveFormat(row.couponCarry30DBp, 75, "30-day coupon carry", "positive", "negative");
    case "dailyChangePct":
      return directMoveFormat(row.dailyChangePct, 2, "Daily price change", "higher", "lower");
    case "weeklyChangePct":
      return directMoveFormat(row.weeklyChangePct, 5, "Weekly price change", "higher", "lower");
    case "rating":
    case "hrRating":
    case "fitchRating":
    case "spRating":
    case "moodysRating":
      return ratingFormat(row[key]);
    case "marketEvent":
      return statusFormat(row.marketEvent, "Market event reported by Valmer");
    case "suspensionStatus":
      return statusFormat(row.suspensionStatus, "Suspension reported by Valmer", true);
    default:
      return null;
  }
}

function inverseMoveFormat(
  value: number | null,
  scale: number,
  label: string,
  favorableDirection: string,
  adverseDirection: string,
): BondComparisonCellFormat | null {
  if (value == null || value === 0) return null;
  const favorable = value < 0;
  return {
    tone: favorable ? "favorable" : "adverse",
    intensity: scaledIntensity(value, scale),
    title: `${label} moved ${favorable ? favorableDirection : adverseDirection}`,
    direction: value > 0 ? "positive" : "negative",
  };
}

function directMoveFormat(
  value: number | null,
  scale: number,
  label: string,
  favorableDirection: string,
  adverseDirection: string,
): BondComparisonCellFormat | null {
  if (value == null || value === 0) return null;
  const favorable = value > 0;
  return {
    tone: favorable ? "favorable" : "adverse",
    intensity: scaledIntensity(value, scale),
    title: `${label} is ${favorable ? favorableDirection : adverseDirection}`,
    direction: value > 0 ? "positive" : "negative",
  };
}

function spreadZScoreFormat(value: number | null): BondComparisonCellFormat | null {
  if (value == null || value === 0) return null;
  const cheap = value > 0;
  return {
    tone: cheap ? "favorable" : "adverse",
    intensity: scaledIntensity(value, 3),
    title: cheap
      ? "Spread is above its trailing mean: cheap versus its own one-year history"
      : "Spread is below its trailing mean: rich versus its own one-year history",
    direction: value > 0 ? "positive" : "negative",
  };
}

function cheapRichFormat(
  value: number | null,
  scale: number,
  label: string,
): BondComparisonCellFormat | null {
  if (value == null || value === 0) return null;
  const cheap = value > 0;
  return {
    tone: cheap ? "favorable" : "adverse",
    intensity: scaledIntensity(value, scale),
    title: `${label} indicates ${cheap ? "cheap" : "rich"} relative value`,
    direction: value > 0 ? "positive" : "negative",
  };
}

function relativeSignalFormat(value: string): BondComparisonCellFormat | null {
  const normalized = value.trim().toLowerCase();
  if (normalized === "cheap") {
    return { tone: "favorable", intensity: 0.72, title: "Cheap versus the active duration regression" };
  }
  if (normalized === "rich") {
    return { tone: "adverse", intensity: 0.72, title: "Rich versus the active duration regression" };
  }
  return null;
}

function ratingFormat(value: string): BondComparisonCellFormat | null {
  const normalized = value
    .toUpperCase()
    .replace(/^HR/, "")
    .replace(/MEX|\.MX|MX/g, "")
    .replace(/[^A-Z0-9+-]/g, "");
  if (/^(AAA|AA[+-]?|A[+-]?|BBB[+-]?|AA[123]|A[123]|BAA[123])$/.test(normalized)) {
    return { tone: "favorable", intensity: 0.46, title: "Investment-grade rating" };
  }
  if (/^(BB[+-]?|B[+-]?|BA[123]|B[123])$/.test(normalized)) {
    return { tone: "watch", intensity: 0.64, title: "Speculative-grade rating" };
  }
  if (/^(CCC[+-]?|CC|C|D|SD|RD|CAA[123]|CA)$/.test(normalized)) {
    return { tone: "adverse", intensity: 0.76, title: "High-risk or default-grade rating" };
  }
  return null;
}

function statusFormat(
  value: string,
  title: string,
  adverse = false,
): BondComparisonCellFormat | null {
  const normalized = value.trim().toUpperCase();
  if (!normalized || ["-", "0", "N", "NO", "NONE", "NORMAL", "ACTIVE", "ACTIVO"].includes(normalized)) {
    return null;
  }
  return { tone: adverse ? "adverse" : "watch", intensity: 0.78, title };
}

function scaledIntensity(value: number, scale: number): number {
  return Math.min(1, Math.max(0.18, Math.abs(value) / scale));
}

function text(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function numeric(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
