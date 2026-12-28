# Markets Analytics Frontend

Iframe-ready Vite React application for Portfolio Analytics, Fixed Income Analytics, Single
Security, and Index Studio. Mexico Fund Competition data is one portfolio source for the generic
portfolio workflows. Extraction and weekly-update state live in the separate
`frontend_extraction/` application.

The FastAPI backend is owned by the adjacent `marketsanalytics` project. Start that project on
port `2030`, then run `npm run dev` from this project root.

For manual development, run the services in separate terminals:

```bash
# marketsanalytics project root
.venv/bin/python -m uvicorn api.app.main:app \
  --host 127.0.0.1 --port 2030 --reload --reload-dir api --reload-dir src

# this repository root
cp .env.example .env.local
npm install
VITE_STANDALONE_API_PROXY=true LOCAL_API_TARGET=http://127.0.0.1:2030 npm run dev
```

Development uses Vite on port 3000. `npm run build` performs strict TypeScript validation and emits
the static SPA under `dist/`; `npm run preview` is reserved for local production-build checks.

Embedded builds call FastAPI through the SDK's `fetchFastApi` transport and require the owning
release's canonical lowercase UID in `VITE_FASTAPI_RESOURCE_RELEASE_UID`. The workflow
(`.mainsequence/workflows/markets-analytics-site.yaml`, `api_version: "3.0.0"`) names that API by
repository and key, `{resource_release: {repository: MarketsAnalytics, key: markets-analytics-api}}`,
and the platform resolves its UID in the site's Environment at every build. The SDK obtains and
refreshes the narrow delegated credential and resolves the opaque RPC URL. Project code does not
accept, persist, or forward a user or platform bearer token. Local development explicitly enables
`VITE_STANDALONE_API_PROXY=true`; the browser calls same-origin `/__local_api` paths and Vite alone
reads `LOCAL_API_TARGET=http://127.0.0.1:2030`.
`VITE_COMMAND_CENTER_ORIGIN` is the one exact parent origin used for the Workbench static-site
`postMessage` handshake. It must never be `*` or come from an unvalidated query parameter. The
FastAPI ResourceRelease owns browser admission through `cors_allowed_origins`; the project
FastAPI application does not install CORS middleware.

The SDK `createStaticSiteIframeClient` installs its message listener before React Router mounts,
then sends the exact version-1
`mainsequence.analytics-workspace` `ready` message to that origin. The Workbench static-site viewer
replies on the same channel with `initialize`. Every valid initialization is applied because theme
changes resend the complete context. The application checks `event.origin`,
`event.source === window.parent`, channel, version, message type, and payload shape before using
the active `themeId`, light/dark mode, or `user.user_uid`. A null user is valid and leaves
`userUid=null`; the UID is untrusted UI/routing context, not authentication. No access token or
Command Center JWT is accepted through this message.

This static-site protocol is distinct from `command-center-iframe@v1`. The reusable iframe package
sends theme tokens in `host:init` and shares a public UID only when its host explicitly places
`user_uid` in `host:init.props`; this application must not mix those message shapes. The production
static-site gateway must allow the exact Command Center origin in its
`Content-Security-Policy: frame-ancestors` response. Vite's `EMBED_FRAME_ANCESTORS` setting covers
only local development and preview—it cannot override a production gateway response such as
`frame-ancestors 'none'`. Command Center must independently permit the deployed application origin
through its own CSP `frame-src` response.

Parent theme and public-user context are kept in memory only. Tokens are never read from the URL,
accepted from parent context, or persisted in browser storage.

The application uses `@dev-mainsequence/command-center-sdk@^0.1.20` and consumes its public theme
entrypoints rather than maintaining a parallel color system or depending on the former standalone
theme package. Its standalone bootstrap uses the SDK's canonical `main-sequence-space` preset.
The Workbench host owns theme selection and fallback, and sends the resolved package `themeId` and
mode in each `initialize` message. Markets Analytics stores that context in memory and applies the
exact SDK preset; it does not translate light/dark modes into preset IDs or choose a fallback theme.
The complete portable package bundle is loaded in its documented order:
fonts, base styles, utilities, markdown, AG Grid, React Flow, and React Grid Layout. Panels use the
shared surface class, nested application chrome uses the package surface-hierarchy variables, and
AG Grid derives font, spacing, header height, and row height from the active preset's tightness
metrics. Chart palettes and document theme attributes also come from the same active preset.

Canonical analytics frames use the SDK `TabularFrameSourceV1` type and
`normalizeTabularFrameSource` at explicitly parsed API boundaries. Composite response parsing is
being migrated incrementally; an existing feature is not replaced or removed unless its SDK-backed
path passes behavior-parity tests. The SDK now owns the version-one
`mainsequence.analytics-workspace` ready/initialize lifecycle, validation, and teardown. The
application retains only its exact parent-origin/channel configuration and separately identified
compatibility events. Delegated `fetchFastApi` is the production transport. The target release UID
is a static-site build input rather than a source-controlled deployment identity; standalone local
runs use only the explicit same-origin proxy.

TanStack is intentionally not a dependency. Search/typeahead uses the bounded project-owned async
resource cache and remains cancellable. Portfolio analysis is selection-owned: choosing a group
schedules the composite core snapshot, maturity analytics, market-data-set inventory, and
portfolio-linked curve discovery concurrently, while every pricing call shares one readiness
promise. Curve preparation starts as soon as the portfolio links resolve. Routes only read this
provider-owned state and do
not start or cancel baseline work.

Application bootstrap blocks the router and every analytical view until the complete pricing
runtime reports ready. The gate uses the API's 30-second readiness wait, retries startup and
transport failures every 30 seconds, and stops after 10 minutes with an explicit retry action.
Cancelling or retrying startup also cancels the obsolete shared readiness request so background
polling cannot survive the gate.

While blocked, the gate renders the backend's real runtime stage timeline. It shows the active
core or pricing batch, elapsed time, and the exact MetaTable model names being resolved. The
underlying SDK attaches each stage in one bulk operation, so the UI intentionally does not show a
synthetic percentage or claim individual-table completion.

If the API connection is interrupted after startup, the API client invalidates shared runtime
readiness and returns the entire application to this blocking gate. The gate reconnects
automatically; individual page Refresh buttons are not responsible for recovering the application
transport.

The selection and the latest frames for Overview, Holdings, Performance, Exposures, Relative,
Diagnostics, and Shock Studio are stored in fixed `localStorage` slots. Records are restored only for
the exact group and portfolio subset. There is no IndexedDB/database and no request-key cache
history; applying page controls simply overwrites that workflow's current slot. Curve scenario
output is part of the Shock Studio slot, so Impact survives route changes and matching-selection
reloads.

A persistent compact debug bar is fixed to the bottom of the iframe. It records actual API request attempts,
HTTP outcomes, duration, sanitized request bodies, network failures, and cancellations. Expand it
to inspect the session log and workflow cache status; the collapsed strip always shows runtime
readiness, route, selection, cache size, active workflows, and in-flight resource count.
Authorization headers are never recorded, sensitive body fields are redacted, and API history is
memory-only with a 150-entry limit.

All tabular frames render through the shared AG Grid Community adapter. TradingView Lightweight
Charts handle financial time series; Apache ECharts handles construction-curve lines and nodes,
categorical charts, heatmaps, impact, and operational visualizations. Both chart engines resolve
their colors from the active CommandCenter preset.

Asset-specific clicks use one shell-owned action menu across AG Grid, custom debt tables, and
interactive chart markers. The primary click never navigates immediately. It offers **Security
analysis**, which is the only action that opens `/single-security`, plus **Historical** and
**Change**, which open bounded Quick Analytics dialogs in place. Canonical and related
`*_asset_identifier` fields are recognized automatically; display columns such as Reference
M-Bond declare an explicit identifier-field binding. Feature code must not create direct
asset-specific Single Security links or a second local asset menu.

The shared menu accepts typed custom actions for the current menu opening. Features resolve those
actions from the clicked field and row; the provider keeps ownership of positioning, dismissal,
focus, and the standard asset actions. Bond Comparison uses this extension for Reference M-Bond
cells: **Quick Spread** opens the selected instrument yield minus the row's assigned reference
M-Bond yield, while Security analysis, Historical, and Change remain available for that M-Bond.
Custom actions are not registered globally and must not be encoded as domain-specific behavior in
the shared menu.

Single-asset Historical and Change use the observed yield series and do not expose a Yield/Spread
switch. A spread is valid only on a surface that defines its comparison leg or benchmark
explicitly; the standalone asset actions do neither.

Reusable bounded analytical surfaces live under `src/components/quick-analytics/`. Quick Change,
Quick History, and Quick Spread consume source-neutral subjects, metrics, series, and statistics;
they can render inline or inside the shared accessible dialog host. Their default observation
window is 90 calendar days. Inception, first-observation, from-start, and all-history defaults are
not supported, and feature adapters must query the selected finite window at the source.

Internal route navigation uses the SDK `0.1.13` `/navigation` export and
`ApplicationNavigationShell`. Its collapsible rail uses the exact existing domain names: Portfolio
Analytics, Fixed Income Analytics, Single Security, Index Studio, and Data Operations. Data
Operations retains the planned Portfolio Factory and Update Runs destinations; extraction Data
Status lives only in `frontend_extraction/`. The rail starts
collapsed to icons while keeping the selected domain's contextual panel open; the SDK control
expands the rail to show all five labels. The SDK owns rail/panel structure, focus movement, active
and unavailable states, and semantic styling; the application owns controlled state, React Router
translation, requirement policy, planned policy, and calculation activity passed through public
callbacks. Embedded mode still hides the duplicate child topbar. The analytics routes remain in
the controlled SDK definitions. `CETES` and `TIIE vs M-Bond Relative Value` remain in the labeled
`Relative Value` section within Fixed Income Analytics.

CETE Relative Value reuses Quick Spread for a current cross-section rather than a time window. It
loads one bounded type-`BI` Valmer snapshot and the existing persisted
`VALMER_TIIE_OVERNIGHT` curve. The API creates a runtime handle directly from its already
materialized zero nodes through canonical `msm_pricing`,
evaluates its discount factor at each exact CETE maturity, and converts it into the comparable
simple yield `(1 / DF - 1) * 360 / days`. The page shows observed CETE yields against the F-TIIE
fair-yield line and ranks `CETE yield - F-TIIE fair yield` in basis points. The date is a request control; search, cheap/rich
classification, and minimum-magnitude controls are local. CETE results, curve nodes, and source
status remain available in shared AG Grid panels. The request defaults explicitly to the shared
latest-available Valmer snapshot (`valuation_date=null`) and displays the resolved as-of date.
The compact CETE-universe AG Grid is the first result surface; the full calculation columns,
F-TIIE evaluation points, and source diagnostics remain collapsed below the charts. The surface
reuses the shared multi-curve chart and treats the API's returned RV value as authoritative.

TIIE vs M-Bond Relative Value follows the same bounded cross-section pattern at
`/fixed-income-analytics/tiie-vs-m-bond-relative-value`. It reads current Valmer type-`M` yields, matches
each maturity to the persisted `VALMER_TIIE_OVERNIGHT` construction nodes without extrapolation,
and ranks the server-calculated M-Bond-minus-TIIE spread. Its primary result is a grouped analytical
table with compact spread formatting and expandable subrows for curve interpolation, Valmer prices,
duration, liquidity, and observation status. Historical statistics, carry, roll-down, and DV01
sizing remain disabled until the TIIE curve has actual persisted history.

Mexico-US Spread is available at `/fixed-income-analytics/mexico-us-spread`. It selects the current
2Y/5Y/10Y/30Y M-Bond benchmarks, reads the corresponding FRED Treasury constant-maturity series
from canonical daily `IndexValuesTS.1d`, and calculates M-Bond-minus-Treasury spreads through the
shared `msm_pricing` spread engine. Source timestamps are normalized to UTC calendar dates and
inner-aligned without forward filling. Banxico and Fed policy rates use an independent policy
frame, so temporary policy-source availability does not disable the Treasury analysis.

Shock Studio selects the latest available curve observation by default. Its configuration first shows
only curves linked through the selected portfolio instruments and pricing market-data-set bindings.
The initial plot requests nodes only for those curves. **Add curve** performs a debounced registry
search and adds the selected result as removable supplemental analysis. All portfolio-linked and
supplemental yield/key-rate curves share one CommandCenter-themed chart. Lines connect construction
values through maturity and retain unobtrusive markers at every persisted key node; node labels stay
in the hover tooltip instead of covering the plot. Raw bond prices remain available in collapsed
node detail for provenance but are never rendered as curve series. The plot does not draw vertical
node stems or derived zero curves. Curve shocks are edited directly on this chart for every
shockable curve at the same time; there is no active-curve mode. Each compact curve row owns an
independent parallel-bump control, a separate shape preset and magnitude, reset actions, and
collapsed precision-node inputs. Every persisted node remains vertically draggable with maturity
locked. Parallel and key-rate components can be combined without overwriting one another, and
bull/bear steepener, bull/bear flattener, and belly presets compile to the existing day-keyed
`keyrate_bp` contract. Preset selection and magnitude changes apply immediately—there is no hidden
draft or separate Apply action. Dragging a node reclassifies the curve as Custom. The visible chart,
persisted Shock Studio slot, and **Run scenario** all consume the same canonical multi-curve shock map,
so the chart is the scenario source of truth without making pricing requests while it is edited.

The prominent **Plot portfolio yields** control above the chart overlays every available selected-
portfolio instrument yield as a compact diamond marker on each curve resolved through
`PricingMarketDataSetCurveBinding`. Marker maturity comes from the persisted pricing instrument and
its vertical position is the instrument's actual latest Valmer `yield_rate`, canonicalized to a
decimal rate by the API—not an interpolated curve value. One batched portfolio-link request carries
only the fast instrument-to-curve relationships. Yield, observation timestamp, source, unit, and
availability status come from the shared maturity/pricing snapshot that already starts in parallel
after group selection, so no second Valmer read or per-instrument browser request is introduced.
The compact chart toolbar shows loading, failure, available, and missing states explicitly; its
retry action reruns only the shared yield snapshot. Marker tooltips compare the observed yield with
the currently displayed shocked curve while markers remain fixed, non-draggable market observations.

Single Security distinguishes a transport failure from an unpriceable asset. If pricing details or
the required Valmer quote are unavailable, the API returns application status `error`, leaves the
valuation total empty instead of reporting a false zero, and the page opens the exact pricing
diagnostics with a prominent summary. An `asset_identifier` URL parameter starts one base valuation
automatically and exposes its pending state both in the control panel and navigation rail. Curves
are selected from the active market-data set by discount, projection, and benchmark role; users do
not enter internal curve UIDs.

## License

Markets Analytics Frontend is licensed under the PolyForm Shield License 1.0.0. See
[LICENSE](LICENSE) for the complete terms.
