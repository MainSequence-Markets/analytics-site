import { expect, test } from "@playwright/test";

function runtimeStatus(status: "starting" | "ready", elapsedSeconds = 1) {
  const coreStatus = status === "ready" ? "ready" : "starting";
  return {
    status,
    core_status: coreStatus,
    message: status === "ready"
      ? "Portfolio, market-data, pricing, and curve schemas are attached."
      : "Attaching portfolio, market-data, and Valmer schemas.",
    elapsed_seconds: elapsedSeconds,
    stages: [
      {
        key: "core",
        label: "Markets and portfolio data",
        status: coreStatus,
        detail: coreStatus === "ready"
          ? "Attached 2 registered MetaTables."
          : "Resolving and attaching 2 registered MetaTables.",
        model_count: 2,
        models: ["AssetTable", "PortfolioTable"],
        elapsed_seconds: elapsedSeconds,
      },
      {
        key: "pricing",
        label: "Pricing and curves",
        status: status === "ready" ? "ready" : "not_started",
        detail: status === "ready"
          ? "Attached 2 registered MetaTables."
          : "Waiting for the preceding runtime stage.",
        model_count: 2,
        models: ["CurveTable", "DiscountCurvesStorage"],
        elapsed_seconds: status === "ready" ? elapsedSeconds : null,
      },
    ],
  };
}

test.beforeEach(async ({ page }) => {
  await page.route(
    "**/workspace/portfolio-analytics/runtime/status**",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(runtimeStatus("ready")),
      });
    },
  );
});

test("blocks the full application until runtime startup completes", async ({ page }) => {
  let releaseRuntime: () => void = () => undefined;
  const runtimeGate = new Promise<void>((resolve) => {
    releaseRuntime = resolve;
  });
  const readinessRequests: string[] = [];
  await page.unroute("**/workspace/portfolio-analytics/runtime/status**");
  await page.route("**/workspace/portfolio-analytics/runtime/status**", async (route) => {
    const url = new URL(route.request().url());
    readinessRequests.push(url.search);
    if (url.searchParams.get("wait_for") === "pricing") {
      await runtimeGate;
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(runtimeStatus("ready", 42)),
      });
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(runtimeStatus("starting")),
    });
  });

  await page.goto("/fixed-income-analytics/bonds");
  await expect(page.getByRole("heading", { name: "Preparing analytics" })).toBeVisible();
  await expect(page.getByText("Markets and portfolio data", { exact: true })).toBeVisible();
  await expect(page.getByText("AssetTable", { exact: true })).toBeVisible();
  await expect(page.getByText("PortfolioTable", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Markets Analytics applications" })).toHaveCount(0);

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole("heading", { name: "Preparing analytics" })).toBeVisible();
  await expect(page.getByText("PortfolioTable", { exact: true })).toBeVisible();

  releaseRuntime();
  await expect(page.getByRole("navigation", { name: "Markets Analytics applications" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Fixed Income Analytics navigation" })).toBeVisible();
  expect(readinessRequests.some((query) => query.includes("wait_for=pricing"))).toBe(true);
});

test("returns to the global runtime gate when the API connection is interrupted", async ({
  page,
}) => {
  let runtimeRequests = 0;
  await page.unroute("**/workspace/portfolio-analytics/runtime/status**");
  await page.route("**/workspace/portfolio-analytics/runtime/status**", async (route) => {
    runtimeRequests += 1;
    if (runtimeRequests === 1) {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(runtimeStatus("ready")),
      });
      return;
    }
    await route.fulfill({
      status: 503,
      headers: { "content-type": "application/json", "retry-after": "30" },
      body: JSON.stringify({ detail: "Backend API is unavailable." }),
    });
  });

  await page.goto("/portfolio-analytics/overview");
  await expect(page.getByRole("navigation", { name: "Markets Analytics applications" })).toBeVisible();

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("analytics-api-connection-interrupted", {
      detail: {
        message: "The application API connection was interrupted. Reconnecting automatically.",
        path: "/workspace/portfolio-analytics/snapshot",
        cause: "Failed to fetch",
      },
    }));
  });

  await expect(page.getByRole("heading", { name: "Preparing analytics" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Markets Analytics applications" })).toHaveCount(0);
  expect(runtimeRequests).toBeGreaterThan(1);
});

test("renders the iframe-ready internal navigation", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.route(
    "**/workspace/fixed-income-analytics/cete-relative-value",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          status: "ready",
          provider: "valmer",
          valuation_date: "2026-07-17",
          curve_effective_date: "2026-07-17",
          curve_identifier: "VALMER_TIIE_OVERNIGHT",
          curve_nodes: frame([], []),
          cete_relative_value: frame([], []),
          summary: frame([], []),
          source_status: frame([], []),
        }),
      });
    },
  );
  await page.goto("/portfolio-analytics/overview");
  await expect(page.getByRole("heading", { name: "Portfolio overview" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Markets Analytics applications" })).toBeVisible();
  await expect(page.getByText("MS", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Fund Intelligence", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Markets workspace", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Fixed Income Analytics" }).click();
  await expect(page.getByRole("navigation", { name: "Fixed Income Analytics navigation" }))
    .toBeVisible();
  await expect(page.getByText("Relative Value", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "CETES" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Single Security" })).toBeVisible();
  await page.getByRole("button", { name: "CETES" }).click();
  await expect(page).toHaveURL(/\/fixed-income-analytics\/cete-relative-value$/);
  await expect(page.getByRole("heading", { name: "CETE Relative Value" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Debug request activity" })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("uses the collapsible SDK rail with the existing application names", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 720 });
  await page.goto("/portfolio-analytics/overview");

  const applicationRail = page.getByRole("complementary", {
    name: "Markets Analytics applications",
  });
  const navigationPanel = page.getByRole("complementary", {
    name: "Portfolio Analytics navigation",
  });
  const panelBounds = await navigationPanel.boundingBox();
  expect(panelBounds?.width).toBeGreaterThanOrEqual(200);
  expect((await applicationRail.boundingBox())?.width).toBeLessThanOrEqual(54);
  await expect(page.getByRole("button", { name: "Overview" })).toBeVisible();
  await applicationRail.getByRole("button", { name: "Expand application navigation" }).click();
  await expect.poll(async () => (await applicationRail.boundingBox())?.width)
    .toBeGreaterThanOrEqual(240);
  for (const name of [
    "Portfolio Analytics",
    "Fixed Income Analytics",
    "Single Security",
    "Index Studio",
    "Data Operations",
  ]) {
    await expect(applicationRail.getByRole("button", { name })).toBeVisible();
  }
  await applicationRail.getByRole("button", { name: "Data Operations" }).click();
  const dataOperationsPanel = page.getByRole("complementary", {
    name: "Data Operations navigation",
  });
  await expect(dataOperationsPanel.getByRole("button", { name: "Portfolio Factory Planned" }))
    .toBeVisible();
  await expect(dataOperationsPanel.getByRole("button", { name: "Update Runs Planned" }))
    .toBeVisible();
  await expect(dataOperationsPanel.getByRole("button", { name: "Data Status" })).toHaveCount(0);
  await applicationRail.getByRole("button", { name: "Portfolio Analytics" }).click();
  await applicationRail.getByRole("button", { name: "Collapse application navigation" }).click();
  await expect.poll(async () => (await applicationRail.boundingBox())?.width)
    .toBeLessThanOrEqual(54);
  await expect(navigationPanel).toBeVisible();
});

test("composes inside an iframe and applies parent context", async ({ page }) => {
  await page.goto("/portfolio-analytics/overview");
  await page.setContent(`
    <style>html, body { margin: 0; } iframe { width: 100vw; height: 100vh; border: 0; }</style>
    <script>
      window.iframeMessages = [];
      window.addEventListener("message", (event) => {
        if (event.origin !== window.location.origin) return;
        window.iframeMessages.push(event.data);
        if (
          event.data?.channel === "mainsequence.analytics-workspace" &&
          event.data?.version === 1 &&
          event.data?.type === "ready"
        ) {
          event.source.postMessage({
            channel: "mainsequence.analytics-workspace",
            version: 1,
            type: "initialize",
            payload: {
              theme: "light",
              themeId: "quartz-light",
              user: { id: "user-1", uid: "user-1", user_uid: "user-1" },
            },
          }, event.origin);
        }
      });
    </script>
    <iframe title="Markets Analytics" src="/portfolio-analytics/overview"></iframe>
  `);

  const child = page.frameLocator('iframe[title="Markets Analytics"]');
  await expect(child.locator(".app-shell")).toHaveAttribute("data-shell-mode", "embedded");
  await expect(child.locator("html")).toHaveAttribute("data-theme", "quartz-light");
  await expect(child.getByRole("banner")).toHaveCount(0);
  await expect(child.getByRole("complementary", {
    name: "Markets Analytics applications",
  })).toBeVisible();
  await expect(child.getByRole("complementary", {
    name: "Portfolio Analytics navigation",
  })).toBeVisible();
  await expect(child.getByRole("button", { name: "Overview" })).toBeVisible();

  await page.evaluate(() => {
    const iframe = document.querySelector<HTMLIFrameElement>('iframe[title="Markets Analytics"]');
    iframe?.contentWindow?.postMessage({
      channel: "mainsequence.analytics-workspace",
      version: 1,
      type: "initialize",
      payload: {
        theme: "dark",
        themeId: "main-sequence-space",
        user: null,
      },
    }, window.location.origin);
  });
  await expect(child.locator("html")).toHaveAttribute("data-theme", "main-sequence-space");

  await child.locator("html").evaluate(() => {
    window.postMessage({
      channel: "mainsequence.analytics-workspace",
      version: 1,
      type: "initialize",
      payload: {
        theme: "light",
        themeId: "quartz-light",
        user: null,
      },
    }, window.location.origin);
  });
  await expect(child.locator("html")).toHaveAttribute("data-theme", "main-sequence-space");

  const messages = await page.evaluate(() => (
    (window as Window & { iframeMessages?: Array<{ type?: string }> }).iframeMessages ?? []
  ));
  expect(messages.some((message) => message.type === "ready")).toBe(true);
  expect(messages.some((message) => message.type === "navigation")).toBe(true);
});

test("keeps one active universe across Portfolio Analytics navigation", async ({ page }) => {
  await page.goto("/portfolio-analytics/overview?group_uid=group-1&group_label=Debt%20Funds");
  const universe = page.getByRole("button", { name: /Active universe/i });
  await expect(universe).toContainText("Debt Funds");
  await expect(page.getByText("Analysis scope", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Shock Studio" }).click();
  await expect(page).toHaveURL(/\/portfolio-analytics\/shock-studio$/);
  await expect(page.getByRole("button", { name: /Active universe/i })).toContainText("Debt Funds");
  await expect(page.getByText("Analysis scope", { exact: true })).toHaveCount(0);

  for (const path of [
    "/fixed-income-analytics/bonds",
    "/single-security",
    "/index-studio",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: /Active universe/i })).toHaveCount(0);
  }
});

test("serves direct SPA routes after a browser reload", async ({ page }) => {
  const response = await page.goto(
    "/fixed-income-analytics/cete-relative-value?valuation_date=2026-07-17",
  );
  await page.reload();

  expect(response?.headers()["content-security-policy"]).toContain("frame-ancestors");
  await expect(page).toHaveURL(/\/fixed-income-analytics\/cete-relative-value\?valuation_date=2026-07-17$/);
  await expect(page.getByRole("heading", { name: "CETE Relative Value" })).toBeVisible();
});

test("keeps Index Studio isolated from portfolio analysis workloads", async ({ page }) => {
  const portfolioAnalysisRequests: string[] = [];
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    if (
      pathname.includes("/workspace/portfolio-analytics/") &&
      !pathname.endsWith("/runtime/status")
    ) {
      portfolioAnalysisRequests.push(pathname);
    }
  });

  await page.goto("/index-studio/new");
  await expect(page.getByRole("heading", { name: "Create Index" })).toBeVisible();
  await page.waitForTimeout(300);

  expect(portfolioAnalysisRequests).toEqual([]);
});

test("shows calculation activity on the navigation section that owns the request", async ({
  page,
}) => {
  let releaseSnapshot: () => void = () => undefined;
  const snapshotGate = new Promise<void>((resolve) => {
    releaseSnapshot = resolve;
  });
  await page.route(
    "**/workspace/portfolio-analytics/runtime/status**",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(runtimeStatus("ready")),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/selected-portfolios",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(frame([], [])),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/snapshot",
    async (route) => {
      await snapshotGate;
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          status: "ready",
          frames: {
            selected_groups: frame([], []),
            selected_portfolios: frame([], []),
          },
        }),
      });
    },
  );

  await page.goto("/portfolio-analytics/overview?group_uid=group-1&group_label=Debt%20Funds");

  const overview = page.getByRole("button", { name: "Overview" });
  await expect(overview).toBeVisible();
  await expect(page.getByRole("status", { name: "Overview calculating" })).toBeVisible();
  await expect(page.getByRole("status", { name: "Holdings calculating" })).toBeVisible();
  await expect(page.locator(".analytics-navigation-spinner").first()).toBeVisible();

  releaseSnapshot();
  await expect(page.getByRole("status", { name: "Overview calculating" })).toHaveCount(0);
  await expect(page.getByRole("status", { name: "Holdings calculating" })).toHaveCount(0);
});

test("keeps analytical controls on the page that owns them", async ({ page }) => {
  await page.goto("/portfolio-analytics/overview");
  await expect(page.getByRole("button", { name: "Apply" })).toHaveCount(0);

  await page.goto("/portfolio-analytics/performance");
  await expect(page.getByLabel("Start date")).toBeVisible();
  await expect(page.getByLabel("Exposure tokens")).toHaveCount(0);

  await page.goto("/portfolio-analytics/exposures");
  await expect(page.getByLabel("Exposure tokens")).toBeVisible();
  await expect(page.getByLabel("Rolling windows (observations)")).toHaveCount(0);

  await page.goto("/portfolio-analytics/relative");
  await expect(page.getByLabel("Rolling windows (observations)")).toBeVisible();
  await expect(page.getByLabel("Exposure tokens")).toHaveCount(0);
});

test("uses the CommandCenter theme without application-level theme or session controls", async ({
  page,
}) => {
  await page.goto("/portfolio-analytics/overview");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "main-sequence-space");
  await expect(page.locator("html")).toHaveAttribute("data-command-center-theme-root", "true");
  await expect(page.locator("html")).toHaveAttribute("data-tightness", "tight");
  await expect(page.locator("html")).toHaveAttribute("data-surface-hierarchy", "soft");
  await expect(page.getByRole("button", { name: "Use light theme" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Use dark theme" })).toHaveCount(0);
  await expect(page.getByText("Embedded session", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Local session", { exact: true })).toHaveCount(0);
});

test("loads the initial curve universe from the latest available observation", async ({
  page,
}) => {
  const prepareRequests: Record<string, unknown>[] = [];
  await page.route(
    "**/workspace/portfolio-analytics/runtime/status**",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(runtimeStatus("ready")),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/selected-portfolios",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(frame([], [])),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/snapshot",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          status: "ready",
          frames: {
            selected_groups: frame(
              ["group_uid", "group"],
              [{ group_uid: "group-1", group: "Debt Funds" }],
            ),
            selected_portfolios: frame(
              ["portfolio_uid", "portfolio", "portfolio_identifier"],
              [{
                portfolio_uid: "portfolio-1",
                portfolio: "Weighted fund",
                portfolio_identifier: "weighted-fund",
              }],
            ),
            portfolio_weight_coverage: frame(
              ["portfolio_uid", "portfolio_identifier", "weight_status", "weight_row_count"],
              [{
                portfolio_uid: "portfolio-1",
                portfolio_identifier: "weighted-fund",
                weight_status: "has_latest_weights",
                weight_row_count: 1,
              }],
            ),
            instrument_yields: frame([], []),
            maturity_buckets: frame([], []),
            missing_maturity_rows: frame([], []),
            snapshot_errors: frame([], []),
          },
        }),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/market-data-sets",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(
          frame(
            ["set_key", "display_name"],
            [{ set_key: "default", display_name: "Default pricing market data" }],
          ),
        ),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/curves/portfolio-links",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(
          frame(
            [
              "curve_identifier",
              "curve_display_name",
              "currency_code",
              "curve_type",
              "portfolio_uid",
              "asset_identifier",
              "role_key",
              "status",
            ],
            [
              {
                curve_identifier: "MXN_GOVT",
                curve_display_name: "MXN Government",
                currency_code: "MXN",
                curve_type: "discount",
                portfolio_uid: "portfolio-1",
                asset_identifier: "M_BONOS_310529",
                role_key: "z_spread_base",
                status: "ready",
              },
            ],
          ),
        ),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/curve-scenario/prepare",
    async (route) => {
      prepareRequests.push(JSON.parse(route.request().postData() ?? "{}"));
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          status: "ready",
          request_hash: "curve-request-1",
          resolution: {
            state: "ready",
            source_position_count: 1,
            requirement_count: 1,
            resolved_curve_count: 1,
            unresolved_requirement_count: 0,
            error_count: 0,
            warning_count: 0,
            message: "Portfolio and supplemental curves resolved successfully.",
          },
          frames: {
            curve_universe: frame(
              [
                "curve_identifier",
                "display_name",
                "currency_code",
                "curve_type",
                "status",
                "selection_source",
                "portfolio_count",
                "instrument_count",
                "effective_curve_date",
              ],
              [
                {
                  curve_identifier: "MXN_GOVT",
                  display_name: "MXN Government",
                  currency_code: "MXN",
                  curve_type: "discount",
                  status: "ready",
                  selection_source: "portfolio requirement",
                  portfolio_count: 1,
                  instrument_count: 1,
                  effective_curve_date: "2026-07-16T00:00:00Z",
                },
              ],
            ),
            curve_requirements: frame([], []),
            base_curve_nodes: frame([], []),
            bumped_curve_nodes: frame([], []),
            pricing_errors: frame([], []),
          },
        }),
      });
    },
  );

  await page.goto(
    "/portfolio-analytics/shock-studio?group_uid=group-1&group_label=Debt%20Funds",
  );

  await expect(page.getByLabel("Curve observation latest available (recommended)")).toBeChecked();
  await expect(page.locator(".curve-configuration")).toContainText("MXN Government");
  await expect(page.locator(".curve-configuration")).toContainText("Portfolio");
  expect(prepareRequests).toHaveLength(1);
  expect(prepareRequests[0].use_latest_curve_observation).toBe(true);
  expect(prepareRequests[0].additional_curve_identifiers).toEqual(["MXN_GOVT"]);
});

test("shows selected portfolios without weights instead of an empty Shock Studio", async ({
  page,
}) => {
  await page.route(
    "**/workspace/portfolio-analytics/runtime/status**",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(runtimeStatus("ready")),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/selected-portfolios",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(frame(
          ["portfolio_uid", "portfolio", "portfolio_identifier"],
          [{
            portfolio_uid: "portfolio-1",
            portfolio: "APIBONO",
            portfolio_identifier: "APIBONO",
          }],
        )),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/snapshot",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          status: "ready",
          frames: {
            selected_groups: frame(
              ["group_uid", "group"],
              [{ group_uid: "group-1", group: "Debt Funds" }],
            ),
            selected_portfolios: frame(
              ["portfolio_uid", "portfolio", "portfolio_identifier"],
              [{
                portfolio_uid: "portfolio-1",
                portfolio: "APIBONO",
                portfolio_identifier: "APIBONO",
              }],
            ),
            portfolio_weight_coverage: frame(
              [
                "portfolio_uid",
                "portfolio_identifier",
                "weight_status",
                "weight_row_count",
                "missing_weight_reason",
              ],
              [{
                portfolio_uid: "portfolio-1",
                portfolio_identifier: "APIBONO",
                weight_status: "missing_latest_weights",
                weight_row_count: 0,
                missing_weight_reason: "source document could not be loaded",
              }],
            ),
            instrument_yields: frame([], []),
            maturity_buckets: frame([], []),
            missing_maturity_rows: frame([], []),
            snapshot_errors: frame([], []),
          },
        }),
      });
    },
  );
  await page.route("**/workspace/portfolio-analytics/market-data-sets", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(frame([], [])) });
  });
  await page.route("**/workspace/portfolio-analytics/curves/portfolio-links", async (route) => {
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(frame([], [])) });
  });
  await page.route("**/workspace/portfolio-analytics/curve-scenario/prepare", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ status: "ready", frames: {}, resolution: null }),
    });
  });

  await page.goto(
    "/portfolio-analytics/shock-studio?group_uid=group-1&group_label=Debt%20Funds",
  );

  await expect(page.getByText("Portfolios are present, but weights are unavailable")).toBeVisible();
  await expect(page.getByLabel("Portfolios without weights")).toContainText("APIBONO");
  await expect(page.getByLabel("Portfolios without weights")).toContainText(
    "source document could not be loaded",
  );
  await expect(page.getByLabel("Portfolio notional")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add curve" })).toHaveCount(0);
});

test("searches groups with a debounced GET and renders tabular results in AG Grid", async ({ page }) => {
  const searchMethods: string[] = [];
  const snapshotSections: string[][] = [];
  let pricingDiscoveryRequests = 0;
  await page.route(
    "**/workspace/portfolio-analytics/runtime/status**",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(runtimeStatus("ready")),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/groups/search?**",
    async (route) => {
      searchMethods.push(route.request().method());
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(
          frame(
            ["group_uid", "unique_identifier", "display_name", "description"],
            [
              {
                group_uid: "7b4cd4f5-454e-4a54-b6e3-f9e30c60d7ae",
                unique_identifier: "peer-funds",
                display_name: "Peer funds",
                description: "Comparable fund group",
              },
            ],
          ),
        ),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/selected-portfolios",
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(
          frame(
            ["portfolio_uid", "portfolio", "portfolio_identifier"],
            [
              {
                portfolio_uid: "cb77dfef-942c-4ccb-bfe3-410fca8eae45",
                portfolio: "Peer fund A",
                portfolio_identifier: "peer-a",
              },
            ],
          ),
        ),
      });
    },
  );
  await page.route(
    "**/workspace/portfolio-analytics/snapshot",
    async (route) => {
      snapshotSections.push(JSON.parse(route.request().postData() ?? "{}").sections ?? []);
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          status: "ready",
          frames: {
            selected_groups: frame(
              ["group_uid", "display_name"],
              [
                {
                  group_uid: "7b4cd4f5-454e-4a54-b6e3-f9e30c60d7ae",
                  display_name: "Peer funds",
                },
              ],
            ),
            selected_portfolios: frame([], []),
          },
        }),
      });
    },
  );
  await page.route("**/workspace/portfolio-analytics/market-data-sets", async (route) => {
    pricingDiscoveryRequests += 1;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(frame([], [])) });
  });

  await page.goto("/portfolio-analytics/overview");
  await page.getByRole("button", { name: /Active universe/i }).click();
  await page.getByPlaceholder("Search group name or identifier…").fill("peer");
  await expect(page.getByRole("option")).toContainText("Peer funds");
  await page.waitForTimeout(400);
  expect(searchMethods).toEqual(["GET"]);
  await page.getByRole("option").click();
  await page.getByRole("button", { name: "Use universe" }).click();
  await expect(page.getByRole("button", { name: /Active universe/i })).toContainText("Peer funds");
  await expect(page.locator(".ag-root")).toBeVisible();
  expect(snapshotSections).toEqual([
    ["overview", "holdings", "performance", "token_exposures", "relative"],
    ["holdings", "maturity_exposures"],
  ]);
  expect(pricingDiscoveryRequests).toBe(0);
});

function frame(columns: string[], rows: Record<string, unknown>[]) {
  return {
    schema: "core.tabular_frame@v1",
    status: "ready",
    error: null,
    columns,
    rows,
  };
}
