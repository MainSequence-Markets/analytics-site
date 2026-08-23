import { describe, expect, it } from "vitest";

import {
  applyApplicationTheme,
  commandCenterThemeResources,
  DEFAULT_APPLICATION_THEME_ID,
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  resolveThemeSelection,
} from "./command-center-theme";

describe("CommandCenter theme integration", () => {
  it("maps the legacy iframe modes to the canonical application presets", () => {
    expect(resolveThemeSelection("dark").id).toBe(DEFAULT_DARK_THEME_ID);
    expect(resolveThemeSelection("light").id).toBe(DEFAULT_LIGHT_THEME_ID);
  });

  it("falls back to Main Sequence Space for an unknown host theme", () => {
    expect(resolveThemeSelection("not-a-theme").id).toBe(DEFAULT_DARK_THEME_ID);
    expect(resolveThemeSelection(undefined).id).toBe(DEFAULT_APPLICATION_THEME_ID);
    expect(resolveThemeSelection(null).id).toBe(DEFAULT_APPLICATION_THEME_ID);
  });

  it("uses the package palette and tight density metrics", () => {
    const resources = commandCenterThemeResources(DEFAULT_DARK_THEME_ID);
    expect(resources.dataViz.categorical[0]).toBe(resources.tokens.primary);
    expect(resources.tightness.table).toMatchObject({
      agGridHeaderHeight: 30,
      agGridRowHeight: 30,
      agGridSpacing: 4,
    });
    expect(resources.surfaceHierarchy).toEqual({
      nestedCardBorderColor: "color-mix(in srgb, var(--border) 42%, transparent)",
      nestedCardBackground: "color-mix(in srgb, var(--background) 90%, var(--card) 10%)",
      nestedCardShadow: "none",
    });
  });

  it("applies the complete package document state", () => {
    const root = document.createElement("div");
    applyApplicationTheme(DEFAULT_DARK_THEME_ID, root);
    expect(root.dataset.theme).toBe(DEFAULT_DARK_THEME_ID);
    expect(root.dataset.commandCenterThemeRoot).toBe("true");
    expect(root.dataset.tightness).toBe("tight");
    expect(root.dataset.surfaceHierarchy).toBe("soft");
    expect(root.classList.contains("dark")).toBe(true);
    expect(root.style.getPropertyValue("--primary")).toBe("#8FB7D9");

    applyApplicationTheme(DEFAULT_LIGHT_THEME_ID, root);
    expect(root.dataset.theme).toBe(DEFAULT_LIGHT_THEME_ID);
    expect(root.dataset.surfaceHierarchy).toBe("flat");
    expect(root.classList.contains("dark")).toBe(false);
  });
});
