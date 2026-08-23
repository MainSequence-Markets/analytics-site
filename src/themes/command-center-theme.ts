import {
  applyThemePresetToRoot,
  getThemeSurfaceHierarchyMetrics,
  getThemeTightnessMetrics,
  mainSequenceSpaceTheme,
  quartzLightTheme,
  resolveCommandCenterThemeById,
  resolveThemeDataVizPalette,
  type ThemePreset,
} from "@dev-mainsequence/command-center-sdk/theme";

export type ThemeMode = "dark" | "light";

export const DEFAULT_APPLICATION_THEME_ID = mainSequenceSpaceTheme.id;
export const DEFAULT_DARK_THEME_ID = DEFAULT_APPLICATION_THEME_ID;
export const DEFAULT_LIGHT_THEME_ID = quartzLightTheme.id;

export function themeIdForMode(mode: ThemeMode): string {
  return mode === "light" ? DEFAULT_LIGHT_THEME_ID : DEFAULT_DARK_THEME_ID;
}

export function resolveApplicationTheme(themeId: string | null | undefined): ThemePreset {
  return (
    (themeId ? resolveCommandCenterThemeById(themeId) : undefined) ??
    mainSequenceSpaceTheme
  );
}

export function resolveThemeSelection(value: string | null | undefined): ThemePreset {
  if (value === "light" || value === "dark") {
    return resolveApplicationTheme(themeIdForMode(value));
  }
  return resolveApplicationTheme(value);
}

export function resolveCommandCenterContextTheme(
  themeId: string | null | undefined,
  mode: ThemeMode | null | undefined,
): ThemePreset {
  return (
    (themeId ? resolveCommandCenterThemeById(themeId) : undefined)
    ?? resolveApplicationTheme(mode ? themeIdForMode(mode) : undefined)
  );
}

export function commandCenterThemeResources(themeId: string) {
  const preset = resolveApplicationTheme(themeId);
  return {
    preset,
    tokens: preset.tokens,
    dataViz: resolveThemeDataVizPalette(preset, preset.tokens),
    tightness: getThemeTightnessMetrics(preset.tightness),
    surfaceHierarchy: getThemeSurfaceHierarchyMetrics(preset.surfaceHierarchy),
  };
}

export function applyApplicationTheme(
  themeId: string,
  root: HTMLElement = document.documentElement,
): ThemePreset {
  const preset = resolveApplicationTheme(themeId);
  applyThemePresetToRoot(root, { theme: preset });
  return preset;
}
