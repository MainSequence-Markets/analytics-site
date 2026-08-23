import type {
  PortfolioSnapshotRequest,
  PortfolioSnapshotSection,
} from "@/lib/api/types";

export const CORE_SNAPSHOT_SECTIONS: PortfolioSnapshotSection[] = [
  "overview",
  "holdings",
  "performance",
  "token_exposures",
  "relative",
];
export const PRICING_SNAPSHOT_SECTIONS: PortfolioSnapshotSection[] = [
  "exposures",
  "maturity_exposures",
  "diagnostics",
];
const WEIGHT_BACKED_SNAPSHOT_SECTIONS: PortfolioSnapshotSection[] = [
  "holdings",
  "exposures",
  "token_exposures",
  "maturity_exposures",
  "diagnostics",
];

export function isPricingSnapshotSection(section: PortfolioSnapshotSection): boolean {
  return PRICING_SNAPSHOT_SECTIONS.includes(section);
}

export type PortfolioSnapshotOptions = Omit<
  PortfolioSnapshotRequest,
  "group_uids" | "portfolio_uids" | "sections"
>;

type Selection = {
  groupUids: string[];
  portfolioUids: string[];
};

export function defaultSnapshotOptions(
  section: PortfolioSnapshotSection,
): PortfolioSnapshotOptions {
  if (section === "holdings") return { include_asset_detail: true };
  if (section === "performance") {
    return { value_start: null, value_end: null, value_row_limit: 5000 };
  }
  if (
    section === "exposures" ||
    section === "token_exposures" ||
    section === "maturity_exposures"
  ) {
    return {
      include_asset_detail: true,
      tokens: ["CETE", "BONO", "UDIBONO"],
      match_mode: "contains",
      case_insensitive: true,
      include_others: true,
      bucket_days: [365, 730, 1825, 3650, 7300],
      value_end: null,
      valuation_date: null,
    };
  }
  if (section === "relative") {
    return {
      value_start: null,
      value_end: null,
      value_row_limit: 5000,
      windows: [21, 63, 126],
      top_n: 3,
      correlation_mode: "prices",
      correlation_min_periods: 20,
      correlation_shape: "long",
    };
  }
  return {};
}

export function snapshotBody(
  section: PortfolioSnapshotSection,
  selection: Selection,
  options: PortfolioSnapshotOptions,
): PortfolioSnapshotRequest {
  const body: PortfolioSnapshotRequest = {
    group_uids: selection.groupUids,
    portfolio_uids: selection.portfolioUids.length ? selection.portfolioUids : null,
    sections: [section],
    ...options,
  };
  if (WEIGHT_BACKED_SNAPSHOT_SECTIONS.includes(section)) {
    return { ...body, include_asset_detail: true };
  }
  return body;
}
