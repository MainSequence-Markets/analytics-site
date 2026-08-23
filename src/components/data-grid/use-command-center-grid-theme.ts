import { themeQuartz } from "ag-grid-community";
import { useMemo } from "react";

import { useCommandCenterTheme } from "@/themes/use-command-center-theme";

export function useCommandCenterGridTheme() {
  const { tokens, tightness } = useCommandCenterTheme();
  const theme = useMemo(
    () =>
      themeQuartz.withParams({
        accentColor: tokens.primary,
        backgroundColor: withAlpha(tokens.card, 0.98),
        foregroundColor: tokens.foreground,
        textColor: tokens.foreground,
        cellTextColor: tokens.foreground,
        borderColor: withAlpha(tokens.border, 0.82),
        headerBackgroundColor: withAlpha(tokens.muted, 0.82),
        headerTextColor: tokens.foreground,
        chromeBackgroundColor: withAlpha(tokens.card, 0.94),
        dataBackgroundColor: withAlpha(tokens.card, 0.98),
        oddRowBackgroundColor: withAlpha(tokens.muted, 0.2),
        rowHoverColor: withAlpha(tokens.muted, 0.55),
        borderRadius: 0,
        wrapperBorderRadius: 0,
        fontFamily: "var(--font-sans)",
        fontSize: cssLengthToPixels(tightness.table.fontSize),
        headerFontSize: cssLengthToPixels(tightness.table.metaFontSize),
        spacing: tightness.table.agGridSpacing,
      }),
    [
      tightness.table.agGridSpacing,
      tightness.table.fontSize,
      tightness.table.metaFontSize,
      tokens,
    ],
  );

  return {
    theme,
    headerHeight: tightness.table.agGridHeaderHeight,
    rowHeight: tightness.table.agGridRowHeight,
  };
}

function withAlpha(color: string, alpha: number): string {
  const normalized = color.trim().replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return color;
  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function cssLengthToPixels(value: string): number {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return 12;
  if (value.trim().endsWith("rem")) return parsed * 16;
  return parsed;
}
