import { describe, expect, it } from "vitest";

import type { TabularFrame } from "@/lib/api/types";

import { bondPage, bondRows, historyStatistics } from "./bonds-model";

describe("Bonds model", () => {
  it("maps canonical bond rows and pagination context", () => {
    const frame: TabularFrame = {
      status: "ready",
      columns: ["asset_identifier"],
      rows: [{
        asset_uid: "asset-1",
        asset_identifier: "M_BONOS_280302",
        security_type: "M",
        issuer: "BONOS",
        series: "280302",
        name: "Federal Government Development Bond",
        rating: "AAA(mex)",
        rating_agency: "Fitch",
        spread: null,
        yield_rate: 8.1,
        clean_price: 99.5,
        dirty_price: 100.2,
        duration: 1.8,
        maturity_date: "2028-03-02",
        liquidity: 0.9,
      }],
      source: {
        kind: "api",
        context: {
          page: 2,
          page_size: 25,
          total_rows: 661,
          total_pages: 27,
          valuation_date: "2026-07-16",
        },
      },
    };

    expect(bondRows(frame)[0]).toMatchObject({
      assetIdentifier: "M_BONOS_280302",
      securityType: "M",
      yieldRate: 8.1,
      spread: null,
    });
    expect(bondPage(frame)).toEqual({
      page: 2,
      pageSize: 25,
      totalRows: 661,
      totalPages: 27,
      valuationDate: "2026-07-16",
    });
  });

  it("reads history statistics without fabricating missing values", () => {
    const response = {
      status: "ready" as const,
      instrument: { asset_identifier: "M_BONOS_280302" },
      metric: "yield" as const,
      period: "1y" as const,
      series: { status: "ready" as const, columns: [], rows: [] },
      statistics: {
        status: "ready" as const,
        columns: [],
        rows: [{ current: 8.1, mean: 7.9, minimum: 7.2, maximum: 8.4, observation_count: 12, available_market_dates: 14, missing_observations: 2, coverage_pct: 85.71 }],
      },
      source_status: { status: "ready" as const, columns: [], rows: [] },
    };
    expect(historyStatistics(response)).toEqual({
      current: 8.1,
      mean: 7.9,
      minimum: 7.2,
      maximum: 8.4,
      observationCount: 12,
      availableMarketDates: 14,
      missingObservations: 2,
      coveragePct: 85.71,
    });
  });
});
