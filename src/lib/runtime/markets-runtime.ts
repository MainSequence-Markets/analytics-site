import { useSyncExternalStore } from "react";

import { ApiError, apiGet, apiPost } from "@/lib/api/client";
import type { RuntimeStatusResponse } from "@/lib/api/types";

const RUNTIME_STATUS_PATH = "/workspace/portfolio-analytics/runtime/status";
const READINESS_WAIT_SECONDS = 30;
const DEFAULT_RETRY_AFTER_MS = 30_000;

let warmupPromise: Promise<RuntimeStatusResponse> | undefined;
let coreReadyPromise: Promise<RuntimeStatusResponse> | undefined;
let pricingReadyPromise: Promise<RuntimeStatusResponse> | undefined;
let warmupController: AbortController | undefined;
let coreReadinessController: AbortController | undefined;
let pricingReadinessController: AbortController | undefined;
const runtimeListeners = new Set<() => void>();
let runtimeSnapshot = {
  coreStatus: "not_started" as RuntimeStatusResponse["core_status"],
  pricingStatus: "not_started" as RuntimeStatusResponse["status"],
  message: "Runtime has not started",
  retryAt: null as number | null,
  stages: [] as RuntimeStatusResponse["stages"],
};

export function useMarketsRuntimeStatus() {
  return useSyncExternalStore(
    (listener) => {
      runtimeListeners.add(listener);
      return () => runtimeListeners.delete(listener);
    },
    () => runtimeSnapshot,
    () => runtimeSnapshot,
  );
}

export function startSharedRuntimeWarmup(): Promise<RuntimeStatusResponse> {
  if (!warmupPromise) {
    const controller = new AbortController();
    warmupController = controller;
    publishRuntime({
      coreStatus: runtimeSnapshot.coreStatus === "ready" ? "ready" : "starting",
      pricingStatus: runtimeSnapshot.pricingStatus === "ready" ? "ready" : "starting",
      message: "Attaching shared markets runtime",
      retryAt: null,
      stages: runtimeSnapshot.stages,
    });
    warmupPromise = apiGet<RuntimeStatusResponse>(RUNTIME_STATUS_PATH, {}, controller.signal)
      .then((status) => {
        publishStatus(status);
        return status;
      })
      .catch((error) => {
        if (warmupController === controller) {
          warmupPromise = undefined;
          warmupController = undefined;
          if (!controller.signal.aborted) {
            publishRuntime({
              coreStatus: "error",
              pricingStatus: "error",
              message: error instanceof Error ? error.message : String(error),
              retryAt: null,
              stages: runtimeSnapshot.stages,
            });
          }
        }
        throw error;
      });
  }
  return warmupPromise;
}

export function waitForPricingRuntime(
  signal?: AbortSignal,
): Promise<RuntimeStatusResponse> {
  if (!pricingReadyPromise) {
    const controller = new AbortController();
    pricingReadinessController = controller;
    pricingReadyPromise = resolvePricingRuntime(controller.signal)
      .then((status) => {
        if (status.status === "ready") {
          warmupPromise = Promise.resolve(status);
          if (!coreReadyPromise) coreReadyPromise = Promise.resolve(status);
        }
        return status;
      })
      .catch((error) => {
        if (pricingReadinessController === controller) {
          pricingReadyPromise = undefined;
          pricingReadinessController = undefined;
          if (!controller.signal.aborted) {
            publishRuntime({
              coreStatus: runtimeSnapshot.coreStatus,
              pricingStatus: "error",
              message: error instanceof Error ? error.message : String(error),
              retryAt: null,
              stages: runtimeSnapshot.stages,
            });
          }
        }
        throw error;
      });
  }
  return followSharedPromise(pricingReadyPromise, signal);
}

export function waitForCoreRuntime(
  signal?: AbortSignal,
): Promise<RuntimeStatusResponse> {
  if (!coreReadyPromise) {
    const controller = new AbortController();
    coreReadinessController = controller;
    coreReadyPromise = resolveCoreRuntime(controller.signal).catch((error) => {
      if (coreReadinessController === controller) {
        coreReadyPromise = undefined;
        coreReadinessController = undefined;
        if (!controller.signal.aborted) {
          publishRuntime({
            coreStatus: "error",
            pricingStatus: runtimeSnapshot.pricingStatus,
            message: error instanceof Error ? error.message : String(error),
            retryAt: null,
            stages: runtimeSnapshot.stages,
          });
        }
      }
      throw error;
    });
  }
  return followSharedPromise(coreReadyPromise, signal);
}

export async function coreApiGet<T>(
  path: string,
  params: Record<string, string | number | boolean | null | undefined> = {},
  signal?: AbortSignal,
): Promise<T> {
  await waitForCoreRuntime(signal);
  try {
    return await apiGet<T>(path, params, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 503) {
      warmupPromise = undefined;
      coreReadyPromise = undefined;
    }
    throw error;
  }
}

export async function coreApiPost<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  await waitForCoreRuntime(signal);
  try {
    return await apiPost<T>(path, body, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 503) {
      warmupPromise = undefined;
      coreReadyPromise = undefined;
    }
    throw error;
  }
}

export async function pricingApiPost<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  await waitForPricingRuntime(signal);
  try {
    return await apiPost<T>(path, body, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 503) {
      warmupPromise = undefined;
      pricingReadyPromise = undefined;
    }
    throw error;
  }
}

export function resetMarketsRuntimeReadiness(): void {
  warmupController?.abort();
  coreReadinessController?.abort();
  pricingReadinessController?.abort();
  warmupPromise = undefined;
  coreReadyPromise = undefined;
  pricingReadyPromise = undefined;
  warmupController = undefined;
  coreReadinessController = undefined;
  pricingReadinessController = undefined;
  publishRuntime({
    coreStatus: "not_started",
    pricingStatus: "not_started",
    message: "Runtime has not started",
    retryAt: null,
    stages: [],
  });
}

async function resolveCoreRuntime(signal: AbortSignal): Promise<RuntimeStatusResponse> {
  try {
    const initial = await startSharedRuntimeWarmup();
    if (initial.status === "error") throw new Error(initial.message);
    if (initial.core_status === "ready") return initial;
  } catch (error) {
    if (!isRetryableRuntimeUnavailable(error)) throw error;
    const status = await waitForRuntimeRetry(
      error,
      "Backend API is unavailable; waiting to retry",
      signal,
      "core",
    );
    if (status.core_status === "ready") return status;
  }

  while (true) {
    try {
      const status = await apiGet<RuntimeStatusResponse>(RUNTIME_STATUS_PATH, {
        wait_for: "core",
        wait_timeout_seconds: READINESS_WAIT_SECONDS,
      }, signal);
      publishStatus(status);
      if (status.status === "error") throw new Error(status.message);
      if (status.core_status === "ready") return status;
      throw new Error(`Core readiness returned unexpected status: ${status.core_status}`);
    } catch (error) {
      if (!isRetryableRuntimeUnavailable(error)) throw error;
      const status = await waitForRuntimeRetry(
        error,
        "Core markets runtime is still attaching",
        signal,
        "core",
      );
      if (status.core_status === "ready") return status;
    }
  }
}

async function resolvePricingRuntime(signal: AbortSignal): Promise<RuntimeStatusResponse> {
  try {
    const initial = await startSharedRuntimeWarmup();
    if (initial.status === "error") throw new Error(initial.message);
    if (initial.status === "ready") return initial;
  } catch (error) {
    if (!isRetryableRuntimeUnavailable(error)) throw error;
    const status = await waitForRuntimeRetry(
      error,
      "Backend API is unavailable; waiting to retry",
      signal,
      "pricing",
    );
    if (status.status === "ready") return status;
  }

  while (true) {
    try {
      const status = await apiGet<RuntimeStatusResponse>(RUNTIME_STATUS_PATH, {
        wait_for: "pricing",
        wait_timeout_seconds: READINESS_WAIT_SECONDS,
      }, signal);
      publishStatus(status);
      if (status.status === "error") throw new Error(status.message);
      if (status.status === "ready") return status;
      throw new Error(`Pricing readiness returned unexpected status: ${status.status}`);
    } catch (error) {
      if (!isRetryableRuntimeUnavailable(error)) throw error;
      const status = await waitForRuntimeRetry(
        error,
        "Pricing runtime is still attaching",
        signal,
        "pricing",
      );
      if (status.status === "ready") return status;
    }
  }
}

function isRetryableRuntimeUnavailable(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 503 && error.retryAfterMs != null;
}

async function waitForRuntimeRetry(
  error: ApiError,
  message: string,
  signal: AbortSignal,
  waitFor: "core" | "pricing",
): Promise<RuntimeStatusResponse> {
  const delay = error.retryAfterMs ?? DEFAULT_RETRY_AFTER_MS;
  publishRuntime({
    coreStatus: runtimeSnapshot.coreStatus,
    pricingStatus: "starting",
    message,
    retryAt: Date.now() + delay,
    stages: runtimeSnapshot.stages,
  });
  const status = await apiGet<RuntimeStatusResponse>(RUNTIME_STATUS_PATH, {}, signal);
  publishStatus(status, Date.now() + delay);
  if (status.status === "error") throw new Error(status.message);
  if (
    (waitFor === "core" && status.core_status === "ready")
    || (waitFor === "pricing" && status.status === "ready")
  ) return status;
  await waitForRetry(delay, signal);
  return status;
}

function followSharedPromise<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException("Request aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Request aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(new DOMException("Request aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const handle = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, Math.max(0, delayMs));
    const onAbort = () => {
      window.clearTimeout(handle);
      reject(new DOMException("Request aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function publishStatus(status: RuntimeStatusResponse, retryAt: number | null = null): void {
  publishRuntime({
    coreStatus: status.core_status,
    pricingStatus: status.status,
    message: status.message,
    retryAt,
    stages: status.stages,
  });
}

function publishRuntime(next: typeof runtimeSnapshot): void {
  runtimeSnapshot = next;
  for (const listener of runtimeListeners) listener();
}
