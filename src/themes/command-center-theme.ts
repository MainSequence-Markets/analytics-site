import {
  applyThemePresetToRoot,
  getThemeSurfaceHierarchyMetrics,
  getThemeTightnessMetrics,
  mainSequenceSpaceTheme,
  resolveCommandCenterThemeById,
  resolveThemeDataVizPalette,
  type ThemePreset,
} from "@dev-mainsequence/command-center-sdk/theme";

export const DEFAULT_APPLICATION_THEME_ID = mainSequenceSpaceTheme.id;

export function resolveApplicationTheme(themeId: string): ThemePreset {
  const preset = resolveCommandCenterThemeById(themeId);
  if (!preset) {
    throw new Error(`Unsupported Command Center theme: ${themeId}`);
  }
  return preset;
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
