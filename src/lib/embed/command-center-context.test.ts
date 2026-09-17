import { describe, expect, it } from "vitest";

import {
  COMMAND_CENTER_BACKEND_REQUEST_TIMEOUT_MS,
  COMMAND_CENTER_CHANNEL,
  COMMAND_CENTER_CONTEXT_VERSION,
  configuredCommandCenterOrigin,
} from "./command-center-context";

describe("Command Center static-site parent context", () => {
  it("normalizes one exact HTTP(S) parent origin and rejects unsafe configuration", () => {
    expect(configuredCommandCenterOrigin("https://command.test/workbench")).toBe(
      "https://command.test",
    );
    expect(configuredCommandCenterOrigin("  ")).toBeNull();
    expect(() => configuredCommandCenterOrigin("*")).toThrow(/exact HTTP\(S\) origin/);
    expect(() => configuredCommandCenterOrigin("javascript:alert(1)")).toThrow(/HTTP or HTTPS/);
    expect(() => configuredCommandCenterOrigin("https://user:secret@command.test")).toThrow(
      /must not contain credentials/,
    );
  });

  it("uses the published static-site channel and protocol version", () => {
    expect(COMMAND_CENTER_CHANNEL).toBe("mainsequence.analytics-workspace");
    expect(COMMAND_CENTER_CONTEXT_VERSION).toBe(1);
    expect(COMMAND_CENTER_BACKEND_REQUEST_TIMEOUT_MS).toBe(120_000);
  });
});
