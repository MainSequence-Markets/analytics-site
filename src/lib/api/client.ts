import { StaticSiteFastApiCredentialError } from "@dev-mainsequence/command-center-sdk/embed";

import {
  beginApiRequest,
  cancelApiRequest,
  completeApiRequest,
  failApiRequest,
  retryApiRequest,
} from "@/lib/debug/request-log";
import { getStaticSiteIframeClient } from "@/lib/embed/bridge";

export const API_NETWORK_ERROR_MESSAGE =
  "The application API connection was interrupted. Reconnecting automatically.";
export const API_CONNECTION_INTERRUPTED_EVENT = "analytics-api-connection-interrupted";
export const API_CONFIGURATION_ERROR_MESSAGE =
  "Embedded deployments require VITE_FASTAPI_RESOURCE_RELEASE_UID; standalone development requires VITE_STANDALONE_API_PROXY=true.";

const LOCAL_API_PREFIX = "/__local_api";
const CANONICAL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type ApiConnectionInterruptedDetail = {
  message: string;
  path: string;
  cause: string;
};

export class ApiConfigurationError extends Error {
  constructor(message: string = API_CONFIGURATION_ERROR_MESSAGE) {
    super(message);
    this.name = "ApiConfigurationError";
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly payload?: unknown,
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

export async function apiGet<T>(
  path: string,
  params: Record<string, string | number | boolean | null | undefined> = {},
  signal?: AbortSignal,
): Promise<T> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value != null) query.set(key, String(value));
  }
  const suffix = query.size ? `?${query.toString()}` : "";
  return apiRequest<T>(`${normalizePath(path)}${suffix}`, { method: "GET", signal });
}

export async function apiPost<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return apiRequest<T>(normalizePath(path), {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
}

async function apiRequest<T>(
  path: string,
  request: { method: "GET" | "POST"; body?: string; signal?: AbortSignal },
): Promise<T> {
  const debugRequestId = beginApiRequest({
    method: request.method,
    path,
    body: request.body,
  });
  let response: Response;
  try {
    response = await fetchApplicationApi(path, {
      method: request.method,
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: request.body,
      cache: "no-store",
      signal: request.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      cancelApiRequest(debugRequestId);
      throw error;
    }
    const transportError = normalizeTransportError(error);
    failApiRequest(debugRequestId, transportError);
    if (!(error instanceof StaticSiteFastApiCredentialError)) {
      window.dispatchEvent(new CustomEvent<ApiConnectionInterruptedDetail>(
        API_CONNECTION_INTERRUPTED_EVENT,
        {
          detail: {
            message: transportError.message,
            path,
            cause: error instanceof Error ? error.message : String(error),
          },
        },
      ));
    }
    throw transportError;
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new ApiError(
      extractMessage(payload) ?? `API request failed (${response.status})`,
      response.status,
      payload,
      parseRetryAfterMs(response.headers.get("retry-after")),
    );
    if (response.status === 503 && error.retryAfterMs != null) {
      retryApiRequest(debugRequestId, error, response.status);
    } else {
      failApiRequest(debugRequestId, error, response.status);
    }
    throw error;
  }
  completeApiRequest(debugRequestId, response.status);
  return payload as T;
}

export async function fetchApplicationApi(
  path: string,
  init: RequestInit,
): Promise<Response> {
  const normalizedPath = normalizePath(path);
  if (standaloneApiProxyEnabled()) {
    return fetch(`${LOCAL_API_PREFIX}${normalizedPath}`, init);
  }

  const resourceReleaseUid = configuredFastApiResourceReleaseUid();
  const client = getStaticSiteIframeClient();
  if (!client) {
    throw new StaticSiteFastApiCredentialError(
      "unsupported",
      "FastAPI access requires the Command Center static-site host.",
    );
  }
  return client.fetchFastApi({ resourceReleaseUid, path: normalizedPath }, init);
}

export function configuredFastApiResourceReleaseUid(
  rawUid: string | undefined = import.meta.env.VITE_FASTAPI_RESOURCE_RELEASE_UID,
): string {
  const uid = rawUid?.trim() ?? "";
  if (!CANONICAL_UUID.test(uid)) {
    throw new ApiConfigurationError(
      `${API_CONFIGURATION_ERROR_MESSAGE} The release UID must be a canonical lowercase UUID.`,
    );
  }
  return uid;
}

export function standaloneApiProxyEnabled(
  rawValue: string | undefined = import.meta.env.VITE_STANDALONE_API_PROXY,
): boolean {
  return rawValue?.trim().toLowerCase() === "true";
}

export function validateApiTransportConfiguration(
  rawUid: string | undefined = import.meta.env.VITE_FASTAPI_RESOURCE_RELEASE_UID,
  rawStandaloneProxy: string | undefined = import.meta.env.VITE_STANDALONE_API_PROXY,
): void {
  if (standaloneApiProxyEnabled(rawStandaloneProxy)) return;
  configuredFastApiResourceReleaseUid(rawUid);
}

export function parseRetryAfterMs(
  value: string | null,
  now: number = Date.now(),
): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const retryAt = Date.parse(value);
  return Number.isNaN(retryAt) ? undefined : Math.max(0, retryAt - now);
}

function normalizePath(path: string): string {
  const value = path.startsWith("/") ? path : `/${path}`;
  if (value.includes("..")) throw new Error("Invalid API path");
  return value;
}

function extractMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (!item || typeof item !== "object") return null;
        const value = item as { loc?: unknown; msg?: unknown };
        const location = Array.isArray(value.loc) ? value.loc.join(".") : "request";
        return typeof value.msg === "string" ? `${location}: ${value.msg}` : null;
      })
      .filter((value): value is string => Boolean(value));
    if (messages.length) return messages.join("; ");
  }
  return null;
}

function normalizeTransportError(error: unknown): ApiError {
  if (!(error instanceof StaticSiteFastApiCredentialError)) {
    return new ApiError(API_NETWORK_ERROR_MESSAGE, 0, {
      cause: error instanceof Error ? error.message : String(error),
    });
  }
  const messages: Record<StaticSiteFastApiCredentialError["code"], string> = {
    access_denied: "Access to the analytics API release was denied.",
    invalid_request: "The analytics API release configuration is invalid.",
    origin_not_allowed: "This static-site origin is not allowed by the analytics API release.",
    release_unavailable: "The analytics API release is unavailable.",
    runtime_starting: "The analytics API runtime is starting.",
    temporarily_unavailable: "The analytics API release is temporarily unavailable.",
    unsupported: "FastAPI access requires the Command Center static-site host.",
  };
  const status = error.code === "access_denied" || error.code === "origin_not_allowed"
    ? 403
    : error.code === "runtime_starting" || error.code === "temporarily_unavailable"
      ? 503
      : 0;
  return new ApiError(messages[error.code], status, { code: error.code });
}
