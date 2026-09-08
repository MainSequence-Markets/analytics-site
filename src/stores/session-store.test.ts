import { describe, expect, it } from "vitest";

import {
  useSessionStore,
} from "./session-store";

describe("session identity state", () => {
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

});
