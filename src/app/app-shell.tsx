import {
  ApplicationNavigationShell,
  type DestinationTrailingRenderProps,
} from "@dev-mainsequence/command-center-sdk/navigation";
import { LoaderCircle } from "lucide-react";
import {
  lazy,
  Suspense,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { DebugStatusBar } from "@/components/dev/debug-status-bar";
import { AssetActionProvider } from "@/components/data-grid/asset-action-provider";
import { calculatingNavigationHrefs } from "@/components/shell/navigation-activity";
import {
  analyticsNavigationApplications,
  navigationApplicationIdsByHref,
  navigationDestinationIdForPathname,
  navigationItemsByHref,
  type NavigationRequirement,
} from "@/components/shell/navigation";
import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";
import {
  calculatingWorkspaceHrefs,
  useWorkspaceActivity,
} from "@/lib/activity/workspace-activity";
import { useAsyncResourceDebug } from "@/lib/async-resource";
import { useRequestLog } from "@/lib/debug/request-log";
import { EmbedBridge } from "@/lib/embed/bridge";

const AssetQuickAnalyticsDialog = lazy(() =>
  import("@/features/fixed-income-analytics/asset-quick-analytics-dialog").then((module) => ({
    default: module.AssetQuickAnalyticsDialog,
  })),
);

function LazyAssetQuickAnalyticsDialog(
  props: ComponentProps<typeof AssetQuickAnalyticsDialog>,
) {
  return (
    <Suspense fallback={<div className="empty">Loading asset analytics…</div>}>
      <AssetQuickAnalyticsDialog {...props} />
    </Suspense>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const activeDestinationId = navigationDestinationIdForPathname(pathname);
  const activeApplicationId = activeDestinationId
    ? navigationApplicationIdsByHref.get(activeDestinationId) ?? null
    : null;
  const [collapsed, setCollapsed] = useState(true);
  const [panelSelection, setPanelSelection] = useState(() => ({
    activeApplicationId,
    openApplicationId: activeApplicationId,
  }));
  const openApplicationId = panelSelection.activeApplicationId === activeApplicationId
    ? panelSelection.openApplicationId
    : activeApplicationId;
  const embedded = typeof window !== "undefined" && window.parent !== window;
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);
  const workspaceActivity = useWorkspaceActivity();
  const { entries } = useRequestLog();
  const resources = useAsyncResourceDebug();
  const hasGroup = Boolean(activeUniverse?.groups.length);
  const calculatingHrefs = useMemo(
    () => {
      const hrefs = calculatingNavigationHrefs(entries, resources.inFlightKeys);
      for (const href of calculatingWorkspaceHrefs(workspaceActivity)) hrefs.add(href);
      const shockActivity = workspaceActivity.find((entry) => entry.id === "shock-studio");
      if (shockActivity?.status === "loading" || shockActivity?.status === "queued") {
        hrefs.add("/portfolio-analytics/scenario-impact");
      }
      return hrefs;
    },
    [entries, resources.inFlightKeys, workspaceActivity],
  );

  return (
    <AssetActionProvider quickAnalytics={LazyAssetQuickAnalyticsDialog}>
      <div className="app-shell" data-shell-mode={embedded ? "embedded" : "standalone"}>
        <EmbedBridge />
        <ApplicationNavigationShell
          activeApplicationId={activeApplicationId}
          activeDestinationId={activeDestinationId}
          applications={analyticsNavigationApplications}
          ariaLabel="Markets Analytics applications"
          className="analytics-navigation-shell"
          collapsed={collapsed}
          contentClassName="analytics-navigation-content"
          label="Markets Analytics"
          onCollapsedChange={setCollapsed}
          onNavigate={({ destinationId }) => navigate(destinationId)}
          onOpenApplicationChange={(nextOpenApplicationId) => {
            setPanelSelection({
              activeApplicationId,
              openApplicationId: nextOpenApplicationId,
            });
          }}
          openApplicationId={openApplicationId}
          panelWidth="264px"
          renderApplicationTrailing={(application) => (
            navigationApplicationIsCalculating(
              application.id,
              calculatingHrefs,
            ) ? (
              <span
                aria-label={`${application.label} calculating`}
                className="analytics-navigation-status"
                role="status"
              >
                <LoaderCircle
                  aria-hidden="true"
                  className="analytics-navigation-spinner"
                  size={14}
                  strokeWidth={2}
                />
              </span>
            ) : null
          )}
          renderDestinationTrailing={({ destination }) => (
            <NavigationDestinationStatus
              calculating={calculatingHrefs.has(destination.id)}
              destination={destination}
              hasGroup={hasGroup}
            />
          )}
        >
          <div className="shell-main">
            <main className="content">{children}</main>
          </div>
        </ApplicationNavigationShell>
        <DebugStatusBar />
      </div>
    </AssetActionProvider>
  );
}

function navigationApplicationIsCalculating(
  applicationId: string,
  calculatingHrefs: ReadonlySet<string>,
): boolean {
  return [...calculatingHrefs].some(
    (href) => navigationApplicationIdsByHref.get(href) === applicationId,
  );
}

function NavigationDestinationStatus({
  calculating,
  destination,
  hasGroup,
}: {
  calculating: boolean;
  destination: DestinationTrailingRenderProps["destination"];
  hasGroup: boolean;
}) {
  const item = navigationItemsByHref.get(destination.id);
  if (!item) return null;

  if (calculating) {
    return (
      <span
        aria-label={`${destination.label} calculating`}
        className="analytics-navigation-status"
        role="status"
      >
        <LoaderCircle
          aria-hidden="true"
          className="analytics-navigation-spinner"
          size={14}
          strokeWidth={2}
        />
      </span>
    );
  }

  if (item.availability === "planned") return null;

  const state = requirementState(item.requirement, hasGroup);
  return state === "ready"
    ? null
    : <small className="analytics-navigation-badge">{state}</small>;
}

function requirementState(
  requirement: NavigationRequirement,
  hasGroup: boolean,
): "ready" | "select group" | "run scenario" {
  if (requirement === "group" && !hasGroup) return "select group";
  if (requirement === "scenario" && !hasGroup) return "select group";
  return "ready";
}
