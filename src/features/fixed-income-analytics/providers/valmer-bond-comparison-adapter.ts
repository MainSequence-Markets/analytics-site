import {
  fixedIncomeCoreGet,
  fixedIncomeCorePost,
} from "./current-market-data-adapter";

import type {
  BondComparisonFilterRequest,
  BondComparisonRequest,
} from "../bond-comparison-client";
import {
  BondComparisonFiltersSchema,
  BondComparisonResponseSchema,
  type BondComparisonFilters,
  type BondComparisonResponse,
} from "../bond-comparison-model";

export async function loadValmerBondComparisonFilters(
  values: BondComparisonFilterRequest,
  signal: AbortSignal,
): Promise<BondComparisonFilters> {
  const payload = await fixedIncomeCoreGet<unknown>(
    "/workspace/fixed-income-analytics/bond-comparison/filters",
    {
      valuation_date: values.valuationDate || undefined,
      security_type: values.securityType || undefined,
    },
    signal,
  );
  return BondComparisonFiltersSchema.parse(payload);
}

export async function loadValmerBondComparison(
  values: BondComparisonRequest,
  signal: AbortSignal,
): Promise<BondComparisonResponse> {
  const payload = await fixedIncomeCorePost<unknown>(
    "/workspace/fixed-income-analytics/bond-comparison",
    {
      scope: values.scope,
      group_uids: values.groupUids,
      portfolio_uids: values.portfolioUids,
      valuation_date: values.valuationDate || null,
      security_types: values.securityTypes,
      issuers: values.issuers,
      currencies: values.currencies,
      sectors: values.sectors,
      ratings: values.ratings,
      rate_types: values.rateTypes,
      reset_types: values.resetTypes,
      min_days: values.minDays,
      max_days: values.maxDays,
      axis: values.axis,
    },
    signal,
  );
  return BondComparisonResponseSchema.parse(payload);
}
