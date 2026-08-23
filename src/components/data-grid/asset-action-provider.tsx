import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";

import {
  AssetActionMenu,
  type AssetMenuCustomAction,
  type AssetSecurityMenuState,
} from "@/components/data-grid/asset-security-context-menu";
import { singleSecurityHref } from "@/components/data-grid/asset-security-action";

export type AssetQuickAnalyticsView = "history" | "change";
export type AssetQuickAnalyticsProps = {
  assetIdentifier: string;
  view: AssetQuickAnalyticsView;
  onClose: () => void;
};

type AssetActionContextValue = {
  openFromElement: (
    assetIdentifier: string,
    element: Element,
    options?: AssetMenuOpenOptions,
  ) => void;
  openAtPoint: (
    assetIdentifier: string,
    x: number,
    y: number,
    options?: AssetMenuOpenOptions,
  ) => void;
  closeMenu: () => void;
};

export type AssetMenuOpenOptions = {
  customActions?: readonly AssetMenuCustomAction[];
};

const AssetActionContext = createContext<AssetActionContextValue | null>(null);

export function AssetActionProvider({
  children,
  quickAnalytics: QuickAnalytics,
}: {
  children: ReactNode;
  quickAnalytics?: ComponentType<AssetQuickAnalyticsProps>;
}) {
  const navigate = useNavigate();
  const [menu, setMenu] = useState<AssetSecurityMenuState | null>(null);
  const [analytics, setAnalytics] = useState<{
    assetIdentifier: string;
    view: AssetQuickAnalyticsView;
  } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openAtPoint = useCallback((
    rawAssetIdentifier: string,
    x: number,
    y: number,
    options?: AssetMenuOpenOptions,
  ) => {
    const assetIdentifier = rawAssetIdentifier.trim();
    if (!assetIdentifier) return;
    setMenu({
      assetIdentifier,
      x,
      y,
      customActions: options?.customActions ?? [],
    });
  }, []);
  const openFromElement = useCallback((
    assetIdentifier: string,
    element: Element,
    options?: AssetMenuOpenOptions,
  ) => {
    const bounds = element.getBoundingClientRect();
    openAtPoint(assetIdentifier, bounds.left, bounds.bottom, options);
  }, [openAtPoint]);
  const context = useMemo(() => ({ openFromElement, openAtPoint, closeMenu }), [closeMenu, openAtPoint, openFromElement]);
  const openAnalytics = useCallback((view: AssetQuickAnalyticsView) => {
    if (!menu) return;
    setAnalytics({
      assetIdentifier: menu.assetIdentifier,
      view,
    });
    setMenu(null);
  }, [menu]);

  return (
    <AssetActionContext.Provider value={context}>
      {children}
      {menu && (
        <AssetActionMenu
          menu={menu}
          onClose={closeMenu}
          onSecurityAnalysis={() => {
            const href = singleSecurityHref(menu.assetIdentifier);
            setMenu(null);
            if (href) navigate(href);
          }}
          onHistorical={() => openAnalytics("history")}
          onChange={() => openAnalytics("change")}
          onCustomAction={(action) => {
            setMenu(null);
            action.onSelect();
          }}
        />
      )}
      {analytics && QuickAnalytics && (
        <QuickAnalytics
          {...analytics}
          key={`${analytics.view}:${analytics.assetIdentifier}`}
          onClose={() => setAnalytics(null)}
        />
      )}
    </AssetActionContext.Provider>
  );
}

export function useAssetActions(): AssetActionContextValue {
  const context = useContext(AssetActionContext);
  if (!context) throw new Error("useAssetActions must be used inside AssetActionProvider.");
  return context;
}
