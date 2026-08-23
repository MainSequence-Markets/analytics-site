import { create } from "zustand";

import {
  DEFAULT_APPLICATION_THEME_ID,
  resolveCommandCenterContextTheme,
  resolveThemeSelection,
  themeIdForMode,
  type ThemeMode,
} from "@/themes/command-center-theme";

export type { ThemeMode } from "@/themes/command-center-theme";
export type EmbedUser = {
  id?: string;
  uid?: string;
  user_uid?: string;
  name?: string;
  email?: string;
};

type SessionState = {
  initialized: boolean;
  parentOrigin: string | null;
  theme: ThemeMode;
  themeId: string;
  user: EmbedUser | null;
  userUid: string | null;
  initialize: (session: {
    parentOrigin?: string | null;
    theme?: ThemeMode;
    themeId?: string;
    user?: EmbedUser | null;
    userUid?: string | null;
  }) => void;
  setTheme: (theme: ThemeMode) => void;
  setThemeId: (themeId: string) => void;
  clear: () => void;
};

export const useSessionStore = create<SessionState>((set) => ({
  initialized: false,
  parentOrigin: null,
  theme: "dark",
  themeId: DEFAULT_APPLICATION_THEME_ID,
  user: null,
  userUid: null,
  initialize: (session) =>
    set(() => {
      const preset = resolveCommandCenterContextTheme(session.themeId, session.theme);
      const userUid = session.userUid ?? session.user?.user_uid ?? null;
      return {
        initialized: true,
        parentOrigin: session.parentOrigin ?? null,
        theme: preset.mode,
        themeId: preset.id,
        user: session.user ?? (userUid
          ? { id: userUid, uid: userUid, user_uid: userUid }
          : null),
        userUid,
      };
    }),
  setTheme: (theme) => set({ theme, themeId: themeIdForMode(theme) }),
  setThemeId: (themeId) => {
    const preset = resolveThemeSelection(themeId);
    set({ theme: preset.mode, themeId: preset.id });
  },
  clear: () =>
    set({
      initialized: false,
      parentOrigin: null,
      theme: "dark",
      themeId: DEFAULT_APPLICATION_THEME_ID,
      user: null,
      userUid: null,
    }),
}));
