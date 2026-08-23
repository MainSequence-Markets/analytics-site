import type {
  BondComparisonAxis,
  BondComparisonFilters,
  BondComparisonResponse,
} from "./bond-comparison-model";
import {
  loadValmerBondComparison,
  loadValmerBondComparisonFilters,
} from "./providers/valmer-bond-comparison-adapter";

export type BondComparisonScopeRequest = {
  scope: "market" | "portfolio_universe";
  groupUids: string[];
  portfolioUids: string[];
};

export type BondComparisonFilterRequest = {
  valuationDate: string;
  securityType: string;
};

export type BondComparisonRequest = BondComparisonScopeRequest & {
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
  axis: BondComparisonAxis;
};

export function loadBondComparisonFilters(
  values: BondComparisonFilterRequest,
  signal: AbortSignal,
): Promise<BondComparisonFilters> {
  return loadValmerBondComparisonFilters(values, signal);
}

export function loadBondComparison(
  values: BondComparisonRequest,
  signal: AbortSignal,
): Promise<BondComparisonResponse> {
  return loadValmerBondComparison(values, signal);
}
