import { create } from "zustand";
import type { StaticSiteIframeThemeMode } from "@dev-mainsequence/command-center-sdk/embed";

import {
  DEFAULT_APPLICATION_THEME_ID,
} from "@/themes/command-center-theme";

export type ThemeMode = StaticSiteIframeThemeMode;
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
    set((current) => {
      const userUid = session.userUid ?? session.user?.user_uid ?? null;
      return {
        initialized: true,
        parentOrigin: session.parentOrigin ?? null,
        theme: session.theme ?? current.theme,
        themeId: session.themeId ?? current.themeId,
        user: session.user ?? (userUid
          ? { id: userUid, uid: userUid, user_uid: userUid }
          : null),
        userUid,
      };
    }),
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
