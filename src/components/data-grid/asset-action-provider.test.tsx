import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ChartSpline } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AssetActionProvider,
  type AssetQuickAnalyticsProps,
  useAssetActions,
} from "@/components/data-grid/asset-action-provider";

const push = vi.hoisted(() => vi.fn());

vi.mock("react-router-dom", () => ({
  useNavigate: () => push,
}));

vi.mock("@/lib/async-resource", () => ({
  useAsyncResource: () => ({
    data: undefined,
    error: null,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

describe("AssetActionProvider", () => {
  beforeEach(() => push.mockReset());
  afterEach(cleanup);

  it("keeps navigation explicit and opens bounded analytics dialogs for the other actions", () => {
    render(<AssetActionProvider quickAnalytics={QuickAnalyticsStub}><AssetTrigger /></AssetActionProvider>);

    fireEvent.click(screen.getByRole("button", { name: "Asset trigger" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /historical/i }));
    expect(screen.getByRole("dialog", { name: "Historical for 91_TLEVISA_17" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Quick analytics metric" })).toBeNull();
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Close quick analytics" }));
    fireEvent.click(screen.getByRole("button", { name: "Asset trigger" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /change/i }));
    expect(screen.getByRole("dialog", { name: "Change for 91_TLEVISA_17" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Quick analytics metric" })).toBeNull();
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Close quick analytics" }));
    fireEvent.click(screen.getByRole("button", { name: "Asset trigger" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /security analysis/i }));
    expect(push).toHaveBeenCalledWith(
      "/single-security?asset_identifier=91_TLEVISA_17",
    );
  });

  it("closes the menu before running a custom action", () => {
    const onCustomAction = vi.fn();
    render(
      <AssetActionProvider>
        <AssetTrigger onCustomAction={onCustomAction} />
        <AssetTrigger label="Standard trigger" />
      </AssetActionProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Asset trigger" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /quick spread/i }));

    expect(onCustomAction).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Standard trigger" }));
    expect(screen.queryByRole("menuitem", { name: /quick spread/i })).toBeNull();
    expect(screen.getByRole("menuitem", { name: /security analysis/i })).toBeTruthy();
  });
});

function AssetTrigger({
  label = "Asset trigger",
  onCustomAction,
}: {
  label?: string;
  onCustomAction?: () => void;
}) {
  const actions = useAssetActions();
  return (
    <button
      type="button"
      onClick={(event) => actions.openFromElement(
        "91_TLEVISA_17",
        event.currentTarget,
        onCustomAction
          ? {
              customActions: [{
                id: "quick-spread",
                label: "Quick Spread",
                description: "Compare yields",
                icon: ChartSpline,
                onSelect: onCustomAction,
              }],
            }
          : undefined,
      )}
    >
      {label}
    </button>
  );
}

function QuickAnalyticsStub({ assetIdentifier, view, onClose }: AssetQuickAnalyticsProps) {
  return (
    <div role="dialog" aria-label={`${view === "history" ? "Historical" : "Change"} for ${assetIdentifier}`}>
      <button type="button" aria-label="Close quick analytics" onClick={onClose}>Close</button>
    </div>
  );
}
