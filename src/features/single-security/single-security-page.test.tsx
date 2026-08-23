import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SingleSecurityPage } from "./single-security-page";

const pricingApiPost = vi.hoisted(() => vi.fn());
let assetIdentifierFromUrl = "91_TLEVISA_17";

vi.mock("react-router-dom", () => ({
  useSearchParams: () => [
    new URLSearchParams(
      assetIdentifierFromUrl ? { asset_identifier: assetIdentifierFromUrl } : {},
    ),
    vi.fn(),
  ],
}));

vi.mock("@/lib/runtime/markets-runtime", () => ({
  pricingApiPost,
}));

vi.mock("@/lib/api/pricing-reference-data", () => ({
  usePricingMarketDataSets: () => ({
    data: {
      status: "ready",
      columns: [],
      rows: [{ set_key: "default", display_name: "Default pricing market data" }],
    },
  }),
}));

vi.mock("@/features/portfolio-analytics/workflows/workflow-provider", () => ({
  useAnalysisWorkflow: () => ({ frames: {} }),
}));

vi.mock("@/components/data-grid/frame-grid", () => ({
  FrameGrid: () => <div data-testid="single-security-grid" />,
}));

vi.mock("@/components/charts/echart", () => ({
  EChart: () => <div data-testid="single-security-chart" />,
  categoricalBarOption: vi.fn(),
}));

afterEach(() => {
  cleanup();
  pricingApiPost.mockReset();
  assetIdentifierFromUrl = "91_TLEVISA_17";
});

describe("SingleSecurityPage", () => {
  it("automatically values a URL asset once and exposes calculation activity", async () => {
    pricingApiPost.mockImplementation(() => new Promise(() => undefined));

    render(<SingleSecurityPage />);

    await waitFor(() => expect(pricingApiPost).toHaveBeenCalledTimes(1));
    expect(pricingApiPost).toHaveBeenCalledWith(
      "/workspace/single-security/valuation/run",
      expect.objectContaining({
        asset_identifier: "91_TLEVISA_17",
        market_data_set: "default",
        target_notional: 1_000_000,
      }),
      expect.any(AbortSignal),
    );
    expect(pricingApiPost.mock.calls[0][1]).not.toHaveProperty("curve_uid");
    expect(screen.getByRole("status").textContent).toContain(
      "Calculating base valuation for 91_TLEVISA_17",
    );
    expect(
      screen.getByRole("button", { name: "Base valuation" }).getAttribute("aria-busy"),
    ).toBe("true");
    expect(screen.queryByText("Curve UID override")).toBeNull();
    expect(screen.getByText(/curves are resolved automatically by valuation role/i)).toBeTruthy();
  });

  it("waits for an explicit asset when the URL has no identifier", async () => {
    assetIdentifierFromUrl = "";

    render(<SingleSecurityPage />);

    expect(pricingApiPost).not.toHaveBeenCalled();
    expect(screen.getByText(/enter an asset identifier/i)).toBeTruthy();
  });
});
