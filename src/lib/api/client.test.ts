import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { fetchFastApi } = vi.hoisted(() => ({ fetchFastApi: vi.fn() }));

vi.mock("@/lib/embed/bridge", () => ({
  getStaticSiteIframeClient: () => ({ fetchFastApi }),
}));

import {
  API_CONNECTION_INTERRUPTED_EVENT,
  API_NETWORK_ERROR_MESSAGE,
  ApiConfigurationError,
  ApiError,
  apiGet,
  configuredFastApiResourceReleaseUid,
  validateApiTransportConfiguration,
} from "./client";

const RELEASE_UID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  fetchFastApi.mockReset();
  vi.stubEnv("VITE_STANDALONE_API_PROXY", "true");
  vi.stubEnv("VITE_FASTAPI_RESOURCE_RELEASE_UID", "");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("API client transport selection", () => {
  it("requires either a canonical release UID or explicit standalone proxy mode", () => {
    expect(() => validateApiTransportConfiguration("", "false")).toThrow(
      ApiConfigurationError,
    );
    expect(() => configuredFastApiResourceReleaseUid("NOT-A-UID")).toThrow(
      /canonical lowercase UUID/,
    );
    expect(() => validateApiTransportConfiguration(undefined, "true")).not.toThrow();
  });

  it("uses the same-origin Vite proxy only in explicit standalone mode", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiGet("/health");

    expect(fetchMock).toHaveBeenCalledWith(
      "/__local_api/health",
      expect.objectContaining({
        headers: expect.not.objectContaining({ authorization: expect.anything() }),
      }),
    );
  });

  it("uses the SDK delegated FastAPI transport for embedded builds", async () => {
    vi.stubEnv("VITE_STANDALONE_API_PROXY", "false");
    vi.stubEnv("VITE_FASTAPI_RESOURCE_RELEASE_UID", RELEASE_UID);
    fetchFastApi.mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), { status: 200 }),
    );

    await apiGet("/health");

    expect(fetchFastApi).toHaveBeenCalledWith(
      { resourceReleaseUid: RELEASE_UID, path: "/health" },
      expect.objectContaining({ method: "GET" }),
    );
  });
});

describe("API client transport errors", () => {
  it("does not expose the browser's raw Failed to fetch message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const interrupted = vi.fn();
    window.addEventListener(API_CONNECTION_INTERRUPTED_EVENT, interrupted, { once: true });

    const request = apiGet("/health");

    await expect(request).rejects.toBeInstanceOf(ApiError);
    await expect(request).rejects.toMatchObject({
      message: API_NETWORK_ERROR_MESSAGE,
      status: 0,
    });
    expect(interrupted).toHaveBeenCalledOnce();
    expect((interrupted.mock.calls[0][0] as CustomEvent).detail).toEqual({
      message: API_NETWORK_ERROR_MESSAGE,
      path: "/health",
      cause: "Failed to fetch",
    });
  });
});
