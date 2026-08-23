import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

export type AsyncResourceKey = readonly unknown[];

type AsyncResourceStatus = "idle" | "loading" | "success" | "error";

type AsyncResourceState<T> = {
  status: AsyncResourceStatus;
  data?: T;
  error: Error | null;
  updatedAt: number;
};

type AsyncResourceEntry<T> = {
  state: AsyncResourceState<T>;
  listeners: Set<() => void>;
  promise?: Promise<T>;
  controller?: AbortController;
  abortTimer?: ReturnType<typeof setTimeout>;
  lastAccessedAt: number;
};

export type AsyncRetry = (
  error: Error,
  attempt: number,
  elapsedMs: number,
) => number | false;

type AsyncResourceOptions<T> = {
  key: AsyncResourceKey;
  loader: (signal: AbortSignal) => Promise<T>;
  enabled?: boolean;
  staleTime?: number;
  retry?: AsyncRetry;
};

const cache = new Map<string, AsyncResourceEntry<unknown>>();
const mutationActivityCounts = new Map<string, number>();
const MAX_CACHE_ENTRIES = 80;
const debugListeners = new Set<() => void>();
const SERVER_DEBUG_SNAPSHOT = {
  cacheEntries: 0,
  inFlight: 0,
  inFlightKeys: [] as string[],
  lastEvent: "cache idle",
  updatedAt: 0,
};
let debugSnapshot = SERVER_DEBUG_SNAPSHOT;

export function useAsyncResource<T>({
  key,
  loader,
  enabled = true,
  staleTime = 60_000,
  retry,
}: AsyncResourceOptions<T>) {
  const cacheKey = serializeResourceKey(key);
  const loaderRef = useRef(loader);
  const retryRef = useRef(retry);
  useEffect(() => {
    loaderRef.current = loader;
    retryRef.current = retry;
  }, [loader, retry]);

  const subscribe = useCallback(
    (listener: () => void) => subscribeToResource(cacheKey, listener),
    [cacheKey],
  );
  const getSnapshot = useCallback(
    () => getResourceEntry<T>(cacheKey).state,
    [cacheKey],
  );
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!enabled) return;
    void loadResource<T>(cacheKey, (signal) => loaderRef.current(signal), {
      staleTime,
      retry: (...args) => retryRef.current?.(...args) ?? false,
    }).catch(() => undefined);
  }, [cacheKey, enabled, staleTime]);

  const refetch = useCallback(
    () =>
      loadResource<T>(cacheKey, (signal) => loaderRef.current(signal), {
        force: true,
        staleTime,
        retry: (...args) => retryRef.current?.(...args) ?? false,
      }),
    [cacheKey, staleTime],
  );

  return {
    data: state.data,
    error: state.error,
    status: state.status,
    isLoading: enabled && state.status === "loading" && state.data === undefined,
    isFetching: enabled && state.status === "loading",
    refetch,
  };
}

export function useAsyncResourceDebug() {
  return useSyncExternalStore(
    (listener) => {
      debugListeners.add(listener);
      return () => debugListeners.delete(listener);
    },
    () => debugSnapshot,
    () => SERVER_DEBUG_SNAPSHOT,
  );
}

export function getAsyncResourceDebugSnapshot() {
  return debugSnapshot;
}

export function prefetchResource<T>(
  key: AsyncResourceKey,
  loader: (signal: AbortSignal) => Promise<T>,
  options: { staleTime?: number; retry?: AsyncRetry } = {},
): Promise<T> {
  return loadResource<T>(serializeResourceKey(key), loader, options);
}

export function seedResource<T>(key: AsyncResourceKey, data: T): void {
  const entry = getResourceEntry<T>(serializeResourceKey(key));
  entry.state = {
    status: "success",
    data,
    error: null,
    updatedAt: Date.now(),
  };
  notify(entry);
}

export function resetAsyncResourceCache(): void {
  for (const entry of cache.values()) {
    entry.controller?.abort();
    if (entry.abortTimer) clearTimeout(entry.abortTimer);
  }
  cache.clear();
  mutationActivityCounts.clear();
  publishDebug("cache reset");
}

export function useAsyncMutation<TData, TVariables = void>({
  mutationFn,
  onSuccess,
  activityKey,
}: {
  mutationFn: (variables: TVariables, signal: AbortSignal) => Promise<TData>;
  onSuccess?: (data: TData, variables: TVariables) => void;
  activityKey?: AsyncResourceKey;
}) {
  const mutationRef = useRef(mutationFn);
  const successRef = useRef(onSuccess);
  const activityKeyRef = useRef(activityKey);
  useEffect(() => {
    mutationRef.current = mutationFn;
    successRef.current = onSuccess;
    activityKeyRef.current = activityKey;
  }, [activityKey, mutationFn, onSuccess]);
  const [state, setState] = useState<{
    data?: TData;
    error: Error | null;
    isPending: boolean;
  }>({ error: null, isPending: false });
  const activeRequest = useRef<{ id: number; controller: AbortController } | undefined>(undefined);
  const requestSequence = useRef(0);

  useEffect(
    () => () => {
      activeRequest.current?.controller.abort();
    },
    [],
  );

  const mutateAsync = useCallback(async (variables: TVariables) => {
    activeRequest.current?.controller.abort();
    const controller = new AbortController();
    const requestId = ++requestSequence.current;
    activeRequest.current = { id: requestId, controller };
    const mutationActivityKey = activityKeyRef.current
      ? serializeResourceKey(activityKeyRef.current)
      : undefined;
    if (mutationActivityKey) beginMutationActivity(mutationActivityKey);
    setState({ data: undefined, error: null, isPending: true });
    try {
      const data = await mutationRef.current(variables, controller.signal);
      if (activeRequest.current?.id !== requestId) return data;
      setState({ data, error: null, isPending: false });
      successRef.current?.(data, variables);
      return data;
    } catch (error) {
      const normalized = normalizeError(error);
      if (activeRequest.current?.id !== requestId || normalized.name === "AbortError") {
        throw normalized;
      }
      setState({ data: undefined, error: normalized, isPending: false });
      throw normalized;
    } finally {
      if (mutationActivityKey) endMutationActivity(mutationActivityKey);
      if (activeRequest.current?.id === requestId) activeRequest.current = undefined;
    }
  }, []);

  const mutate = useCallback(
    (variables: TVariables) => {
      void mutateAsync(variables).catch(() => undefined);
    },
    [mutateAsync],
  );

  return { ...state, mutate, mutateAsync };
}

export function serializeResourceKey(key: AsyncResourceKey): string {
  return JSON.stringify(stableValue(key));
}

function getResourceEntry<T>(cacheKey: string): AsyncResourceEntry<T> {
  const existing = cache.get(cacheKey) as AsyncResourceEntry<T> | undefined;
  if (existing) return existing;
  const entry: AsyncResourceEntry<T> = {
    state: { status: "idle", error: null, updatedAt: 0 },
    listeners: new Set(),
    lastAccessedAt: Date.now(),
  };
  cache.set(cacheKey, entry as AsyncResourceEntry<unknown>);
  pruneCache();
  return entry;
}

function subscribeToResource(cacheKey: string, listener: () => void): () => void {
  const entry = getResourceEntry(cacheKey);
  if (entry.abortTimer) {
    clearTimeout(entry.abortTimer);
    entry.abortTimer = undefined;
  }
  entry.listeners.add(listener);
  return () => {
    entry.listeners.delete(listener);
    if (!entry.listeners.size && entry.promise && entry.controller) {
      entry.abortTimer = setTimeout(() => {
        entry.abortTimer = undefined;
        if (!entry.listeners.size && entry.promise) {
          entry.controller?.abort();
          publishDebug("superseded request cancelled");
        }
      }, 0);
    }
  };
}

async function loadResource<T>(
  cacheKey: string,
  loader: (signal: AbortSignal) => Promise<T>,
  options: {
    force?: boolean;
    staleTime?: number;
    retry?: AsyncRetry;
  },
): Promise<T> {
  const entry = getResourceEntry<T>(cacheKey);
  entry.lastAccessedAt = Date.now();
  const staleTime = options.staleTime ?? 60_000;
  if (entry.promise) {
    publishDebug("request deduplicated");
    return entry.promise;
  }
  if (
    !options.force &&
    entry.state.status === "success" &&
    Date.now() - entry.state.updatedAt < staleTime
  ) {
    publishDebug("cache hit");
    return entry.state.data as T;
  }

  const controller = new AbortController();
  entry.controller = controller;
  const startedAt = Date.now();
  entry.state = {
    ...entry.state,
    status: "loading",
    error: null,
  };
  notify(entry);

  entry.promise = (async () => {
    let attempt = 0;
    while (true) {
      try {
        const data = await loader(controller.signal);
        entry.state = {
          status: "success",
          data,
          error: null,
          updatedAt: Date.now(),
        };
        notify(entry);
        return data;
      } catch (error) {
        const normalized = normalizeError(error);
        if (normalized.name === "AbortError") {
          entry.state = {
            ...entry.state,
            status: entry.state.data === undefined ? "idle" : "success",
            error: null,
          };
          notify(entry);
          throw normalized;
        }
        const delay = options.retry?.(normalized, attempt, Date.now() - startedAt) ?? false;
        if (delay === false) {
          entry.state = {
            ...entry.state,
            status: "error",
            error: normalized,
          };
          notify(entry);
          throw normalized;
        }
        await waitForRetry(delay, controller.signal);
        attempt += 1;
      }
    }
  })().finally(() => {
    entry.promise = undefined;
    entry.controller = undefined;
    publishDebug("request settled");
  });

  publishDebug("network request started");

  return entry.promise;
}

function notify(entry: AsyncResourceEntry<unknown>): void {
  for (const listener of entry.listeners) listener();
}

function pruneCache(): void {
  if (cache.size <= MAX_CACHE_ENTRIES) return;
  const removable = [...cache.entries()]
    .filter(([, entry]) => !entry.promise && entry.listeners.size === 0)
    .sort(([, left], [, right]) => left.lastAccessedAt - right.lastAccessedAt);
  while (cache.size > MAX_CACHE_ENTRIES && removable.length) {
    const [key] = removable.shift()!;
    cache.delete(key);
  }
}

function publishDebug(lastEvent: string): void {
  const resourceKeys = [...cache.entries()]
    .filter(([, entry]) => Boolean(entry.promise))
    .map(([key]) => key);
  const mutationKeys = [...mutationActivityCounts.entries()]
    .filter(([, count]) => count > 0)
    .map(([key]) => key);
  const inFlightKeys = [...new Set([...resourceKeys, ...mutationKeys])];
  debugSnapshot = {
    cacheEntries: cache.size,
    inFlight: inFlightKeys.length,
    inFlightKeys,
    lastEvent,
    updatedAt: Date.now(),
  };
  for (const listener of debugListeners) listener();
}

function beginMutationActivity(cacheKey: string): void {
  mutationActivityCounts.set(cacheKey, (mutationActivityCounts.get(cacheKey) ?? 0) + 1);
  publishDebug(`mutation started · ${cacheKey}`);
}

function endMutationActivity(cacheKey: string): void {
  const remaining = (mutationActivityCounts.get(cacheKey) ?? 1) - 1;
  if (remaining > 0) mutationActivityCounts.set(cacheKey, remaining);
  else mutationActivityCounts.delete(cacheKey);
  publishDebug(`mutation settled · ${cacheKey}`);
}

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const handle = window.setTimeout(resolve, Math.max(0, delayMs));
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(handle);
        reject(new DOMException("Request aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

function stableValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, stableValue(item)]),
    );
  }
  return value === undefined ? "__undefined__" : value;
}

function normalizeError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
