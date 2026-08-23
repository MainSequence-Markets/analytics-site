import {
  ArrowUpDown,
  ChartNoAxesCombined,
  History,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";

export interface AssetMenuCustomAction {
  id: string;
  label: string;
  description?: string;
  icon: LucideIcon;
  disabled?: boolean;
  onSelect: () => void;
}

export interface AssetSecurityMenuState {
  assetIdentifier: string;
  x: number;
  y: number;
  customActions: readonly AssetMenuCustomAction[];
}

export function AssetActionMenu({
  menu,
  onClose,
  onSecurityAnalysis,
  onHistorical,
  onChange,
  onCustomAction,
}: {
  menu: AssetSecurityMenuState;
  onClose: () => void;
  onSecurityAnalysis: () => void;
  onHistorical: () => void;
  onChange: () => void;
  onCustomAction: (action: AssetMenuCustomAction) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const initialPosition = fitMenuToViewport(menu.x, menu.y, 280, 0);

  useLayoutEffect(() => {
    const element = menuRef.current;
    if (!element) return;
    const bounds = element.getBoundingClientRect();
    const position = fitMenuToViewport(menu.x, menu.y, bounds.width, bounds.height);
    element.style.left = `${position.left}px`;
    element.style.top = `${position.top}px`;
  }, [menu]);

  useEffect(() => {
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("pointerdown", closeOnOutsidePress);
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", onClose, true);
    menuRef.current?.querySelector<HTMLButtonElement>("[role='menuitem']")?.focus();

    return () => {
      window.removeEventListener("pointerdown", closeOnOutsidePress);
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="asset-security-menu"
      role="menu"
      aria-label={`Actions for ${menu.assetIdentifier}`}
      style={initialPosition}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="asset-security-menu-label">
        <span>Asset</span>
        <code title={menu.assetIdentifier}>{menu.assetIdentifier}</code>
      </div>
      {menu.customActions.length > 0 && (
        <div className="asset-security-menu-group" role="group" aria-label="Context actions">
          <div className="asset-security-menu-group-label">Context</div>
          {menu.customActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={() => onCustomAction(action)}
                key={action.id}
              >
                <Icon size={15} aria-hidden="true" />
                <span>
                  <strong>{action.label}</strong>
                  {action.description && <small>{action.description}</small>}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="asset-security-menu-group" role="group" aria-label="Asset actions">
        {menu.customActions.length > 0 && (
          <div className="asset-security-menu-group-label">Asset actions</div>
        )}
        <button
          type="button"
          role="menuitem"
          onClick={onSecurityAnalysis}
        >
          <ChartNoAxesCombined size={15} aria-hidden="true" />
          <span>
            <strong>Security analysis</strong>
            <small>Open valuation and curve scenarios</small>
          </span>
        </button>
        <button type="button" role="menuitem" onClick={onHistorical}>
          <History size={15} aria-hidden="true" />
          <span>
            <strong>Historical</strong>
            <small>Open bounded observed-yield history</small>
          </span>
        </button>
        <button type="button" role="menuitem" onClick={onChange}>
          <ArrowUpDown size={15} aria-hidden="true" />
          <span>
            <strong>Change</strong>
            <small>Compare current level with prior horizons</small>
          </span>
        </button>
      </div>
    </div>
  );
}

function fitMenuToViewport(
  x: number,
  y: number,
  menuWidth: number,
  menuHeight: number,
): { left: number; top: number } {
  const margin = 8;
  return {
    left: Math.max(margin, Math.min(x, window.innerWidth - menuWidth - margin)),
    top: Math.max(margin, Math.min(y, window.innerHeight - menuHeight - margin)),
  };
}
