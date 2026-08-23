import { describe, expect, it } from "vitest";

import {
  DEFAULT_APPLICATION_THEME_ID,
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
} from "@/themes/command-center-theme";

import {
  useSessionStore,
} from "./session-store";

describe("session theme state", () => {
  it("keeps legacy light/dark controls synchronized with preset ids", () => {
    useSessionStore.getState().setTheme("light");
    expect(useSessionStore.getState()).toMatchObject({
      theme: "light",
      themeId: DEFAULT_LIGHT_THEME_ID,
    });

    useSessionStore.getState().setTheme("dark");
    expect(useSessionStore.getState()).toMatchObject({
      theme: "dark",
      themeId: DEFAULT_DARK_THEME_ID,
    });
  });

  it("accepts a valid CommandCenter theme id from an iframe host", () => {
    useSessionStore.getState().initialize({ themeId: "quartz-light" });
    expect(useSessionStore.getState()).toMatchObject({
      initialized: true,
      theme: "light",
      themeId: "quartz-light",
    });
  });

  it("uses the host mode when its theme id is not available in the local package", () => {
    useSessionStore.getState().initialize({
      theme: "light",
      themeId: "future-command-center-light-theme",
    });

    expect(useSessionStore.getState()).toMatchObject({
      initialized: true,
      theme: "light",
      themeId: DEFAULT_LIGHT_THEME_ID,
    });
  });

  it("keeps the Command Center user UID in memory for the embed session", () => {
    useSessionStore.getState().initialize({
      user: {
        id: "user-public-uid",
        uid: "user-public-uid",
        user_uid: "user-public-uid",
      },
    });

    expect(useSessionStore.getState().user).toEqual({
      id: "user-public-uid",
      uid: "user-public-uid",
      user_uid: "user-public-uid",
    });
    expect(useSessionStore.getState().userUid).toBe("user-public-uid");
  });

  it("supports the Workbench null-user context", () => {
    useSessionStore.getState().initialize({ user: null, userUid: null });

    expect(useSessionStore.getState()).toMatchObject({
      initialized: true,
      user: null,
      userUid: null,
    });
  });

  it("uses the standard application fallback when the iframe omits its theme", () => {
    useSessionStore.getState().setTheme("light");

    useSessionStore.getState().initialize({ parentOrigin: "https://host.test" });

    expect(useSessionStore.getState()).toMatchObject({
      initialized: true,
      theme: "dark",
      themeId: DEFAULT_APPLICATION_THEME_ID,
      userUid: null,
    });
  });

  it("returns to the standard fallback when the iframe session is cleared", () => {
    useSessionStore.getState().setTheme("light");

    useSessionStore.getState().clear();

    expect(useSessionStore.getState()).toMatchObject({
      initialized: false,
      theme: "dark",
      themeId: DEFAULT_APPLICATION_THEME_ID,
      userUid: null,
    });
  });
});
