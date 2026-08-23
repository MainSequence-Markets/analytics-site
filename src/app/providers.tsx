import { useEffect, type ReactNode } from "react";

import { useSessionStore } from "@/stores/session-store";
import { applyApplicationTheme } from "@/themes/command-center-theme";

export function Providers({ children }: { children: ReactNode }) {
  const theme = useSessionStore((state) => state.theme);
  const themeId = useSessionStore((state) => state.themeId);
  useEffect(() => {
    applyApplicationTheme(themeId);
    document.documentElement.style.colorScheme = theme;
  }, [theme, themeId]);
  return children;
}
