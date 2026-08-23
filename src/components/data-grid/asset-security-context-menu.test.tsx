import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ChartSpline } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssetActionMenu } from "@/components/data-grid/asset-security-context-menu";

describe("AssetActionMenu", () => {
  afterEach(cleanup);

  it("offers security analysis, historical, and change actions", () => {
    const onClose = vi.fn();
    const onSecurityAnalysis = vi.fn();
    const onHistorical = vi.fn();
    const onChange = vi.fn();
    render(
      <AssetActionMenu
        menu={{
          assetIdentifier: "BI_CETES 26/+",
          x: 100,
          y: 120,
          customActions: [],
        }}
        onClose={onClose}
        onSecurityAnalysis={onSecurityAnalysis}
        onHistorical={onHistorical}
        onChange={onChange}
        onCustomAction={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("menuitem", { name: /security analysis/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /historical/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /change/i }));

    expect(onSecurityAnalysis).toHaveBeenCalledOnce();
    expect(onHistorical).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("renders contextual actions before the standard asset actions", () => {
    const customAction = {
      id: "quick-spread",
      label: "Quick Spread",
      description: "ALSEA 26-3 yield minus this M-Bond",
      icon: ChartSpline,
      onSelect: vi.fn(),
    };
    const onCustomAction = vi.fn();

    render(
      <AssetActionMenu
        menu={{
          assetIdentifier: "M_BONOS_341123",
          x: 100,
          y: 120,
          customActions: [customAction],
        }}
        onClose={vi.fn()}
        onSecurityAnalysis={vi.fn()}
        onHistorical={vi.fn()}
        onChange={vi.fn()}
        onCustomAction={onCustomAction}
      />,
    );

    expect(screen.getByRole("group", { name: "Context actions" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Asset actions" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: /quick spread/i }));
    expect(onCustomAction).toHaveBeenCalledWith(customAction);
  });
});
