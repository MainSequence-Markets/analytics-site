import { lazy } from "react";
import { Navigate, Outlet, createBrowserRouter } from "react-router-dom";

import { Application } from "@/app/application";
import { RouteErrorBoundary } from "@/app/error-boundary";
import { PortfolioAnalyticsLayout } from "@/features/portfolio-analytics/portfolio-analytics-layout";
import { ShockStudioLayout } from "@/features/portfolio-analytics/shock-studio/shock-studio-layout";
import { ActiveUniverseShell } from "@/features/portfolio-analytics/universe";
import { BondComparisonLayout } from "@/features/fixed-income-analytics/bond-comparison-layout";
import { DailyMoversLayout } from "@/features/fixed-income-analytics/daily-movers-layout";

const BondComparisonPage = lazy(() =>
  import("@/features/fixed-income-analytics/bond-comparison-page").then((module) => ({
    default: module.BondComparisonPage,
  })),
);
const BondsPage = lazy(() =>
  import("@/features/fixed-income-analytics/bonds-page").then((module) => ({
    default: module.BondsPage,
  })),
);
const CeteRelativeValuePage = lazy(() =>
  import("@/features/fixed-income-analytics/cete-relative-value-page").then((module) => ({
    default: module.CeteRelativeValuePage,
  })),
);
const PortfolioAnalyticsSectionPage = lazy(() =>
  import("@/features/portfolio-analytics/section-page").then((module) => ({
    default: module.PortfolioAnalyticsSectionPage,
  })),
);
const ShockStudioPage = lazy(() =>
  import("@/features/portfolio-analytics/shock-studio/shock-studio-page").then((module) => ({
    default: module.ShockStudioPage,
  })),
);
const DailyMoversPage = lazy(() =>
  import("@/features/fixed-income-analytics/daily-movers-page").then((module) => ({
    default: module.DailyMoversPage,
  })),
);
const PortfolioExposurePage = lazy(() =>
  import("@/features/portfolio-analytics/exposure-page").then((module) => ({
    default: module.PortfolioExposurePage,
  })),
);
const ShockImpactPage = lazy(() =>
  import("@/features/portfolio-analytics/shock-studio/impact-page").then((module) => ({
    default: module.ShockImpactPage,
  })),
);
const IndexStudioPage = lazy(() =>
  import("@/features/index-studio/index-studio-page").then((module) => ({
    default: module.IndexStudioPage,
  })),
);
const MBondSpreadsPage = lazy(() =>
  import("@/features/fixed-income-analytics/m-bond-spreads-page").then((module) => ({
    default: module.MBondSpreadsPage,
  })),
);
const MexicoUSSpreadPage = lazy(() =>
  import("@/features/fixed-income-analytics/mexico-us-spread-page").then((module) => ({
    default: module.MexicoUSSpreadPage,
  })),
);
const SingleSecurityPage = lazy(() =>
  import("@/features/single-security/single-security-page").then((module) => ({
    default: module.SingleSecurityPage,
  })),
);
const TiieMBondRelativeValuePage = lazy(() =>
  import("@/features/fixed-income-analytics/tiie-m-bond-relative-value-page").then((module) => ({
    default: module.TiieMBondRelativeValuePage,
  })),
);
const TestMenyPage = lazy(() =>
  import("@/features/fixed-income-analytics/test-meny-page").then((module) => ({
    default: module.TestMenyPage,
  })),
);

function PortfolioWorkspaceLayout() {
  return (
    <PortfolioAnalyticsLayout>
      <Outlet />
    </PortfolioAnalyticsLayout>
  );
}

function PortfolioUniverseLayout() {
  return (
    <ActiveUniverseShell>
      <Outlet />
    </ActiveUniverseShell>
  );
}

function ShockWorkspaceLayout() {
  return (
    <ShockStudioLayout>
      <Outlet />
    </ShockStudioLayout>
  );
}

function BondComparisonWorkspaceLayout() {
  return (
    <BondComparisonLayout>
      <Outlet />
    </BondComparisonLayout>
  );
}

function DailyMoversWorkspaceLayout() {
  return (
    <DailyMoversLayout>
      <Outlet />
    </DailyMoversLayout>
  );
}

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Application />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { index: true, element: <Navigate to="/portfolio-analytics/overview" replace /> },
      {
        path: "portfolio-analytics",
        element: <PortfolioUniverseLayout />,
        children: [
          { index: true, element: <Navigate to="overview" replace /> },
          {
            element: <PortfolioWorkspaceLayout />,
            children: [
              { path: "overview", element: <PortfolioAnalyticsSectionPage section="overview" /> },
              { path: "holdings", element: <PortfolioAnalyticsSectionPage section="holdings" /> },
              { path: "performance", element: <PortfolioAnalyticsSectionPage section="performance" /> },
              { path: "exposures", element: <PortfolioExposurePage /> },
              { path: "relative", element: <PortfolioAnalyticsSectionPage section="relative" /> },
              { path: "diagnostics", element: <PortfolioAnalyticsSectionPage section="diagnostics" /> },
            ],
          },
          {
            element: <ShockWorkspaceLayout />,
            children: [
              { path: "shock-studio", element: <ShockStudioPage /> },
              { path: "scenario-impact", element: <ShockImpactPage /> },
            ],
          },
        ],
      },
      {
        path: "fixed-income-analytics",
        children: [
          { index: true, element: <Navigate to="daily-movers" replace /> },
          {
            element: <DailyMoversWorkspaceLayout />,
            children: [{ path: "daily-movers", element: <DailyMoversPage /> }],
          },
          { path: "bonds", element: <BondsPage /> },
          {
            element: <BondComparisonWorkspaceLayout />,
            children: [{ path: "bond-comparison", element: <BondComparisonPage /> }],
          },
          { path: "m-bond-spreads", element: <MBondSpreadsPage /> },
          { path: "cete-relative-value", element: <CeteRelativeValuePage /> },
          {
            path: "tiie-vs-m-bond-relative-value",
            element: <TiieMBondRelativeValuePage />,
          },
          { path: "test-meny", element: <TestMenyPage /> },
          { path: "mexico-us-spread", element: <MexicoUSSpreadPage /> },
        ],
      },
      { path: "single-security", element: <SingleSecurityPage /> },
      { path: "index-studio", element: <IndexStudioPage mode="catalog" /> },
      { path: "index-studio/new", element: <IndexStudioPage mode="new" /> },
      { path: "index-studio/:identifier", element: <IndexStudioPage mode="detail" /> },
      { path: "*", element: <div className="empty">This analytical page does not exist.</div> },
    ],
  },
]);
