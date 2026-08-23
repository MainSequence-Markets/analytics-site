import { useMemo } from "react";

import { useSessionStore } from "@/stores/session-store";
import { commandCenterThemeResources } from "@/themes/command-center-theme";

export function useCommandCenterTheme() {
  const themeId = useSessionStore((state) => state.themeId);
  return useMemo(() => commandCenterThemeResources(themeId), [themeId]);
}
