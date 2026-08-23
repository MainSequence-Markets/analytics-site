import { useSyncExternalStore } from "react";

export type RequestLogStatus = "pending" | "retrying" | "success" | "error" | "cancelled";

export type RequestLogEntry = {
  id: string;
  method: "GET" | "POST";
  path: string;
  label: string;
  status: RequestLogStatus;
  startedAt: number;
  finishedAt?: number;
  durationMs?: number;
  httpStatus?: number;
  requestBody?: string;
  error?: string;
};

export type RequestLogSnapshot = {
  entries: RequestLogEntry[];
  updatedAt: number;
};

const MAX_ENTRIES = 150;
const MAX_BODY_LENGTH = 4_000;
const SENSITIVE_KEY = /authorization|cookie|password|secret|token|api[-_]?key/i;
const listeners = new Set<() => void>();

let sequence = 0;
let snapshot: RequestLogSnapshot = { entries: [], updatedAt: 0 };

export function useRequestLog(): RequestLogSnapshot {
  return useSyncExternalStore(subscribe, getRequestLogSnapshot, getRequestLogSnapshot);
}

export function beginApiRequest(request: {
  method: "GET" | "POST";
  path: string;
  body?: string;
}): string {
  const startedAt = Date.now();
  const id = `${startedAt.toString(36)}-${(++sequence).toString(36)}`;
  const entry: RequestLogEntry = {
    id,
    method: request.method,
    path: redactDebugPath(request.path),
    label: describeApiRequest(request.path, request.body),
    status: "pending",
    startedAt,
    requestBody: summarizeRequestBody(request.body),
  };
  publish([entry, ...snapshot.entries].slice(0, MAX_ENTRIES));
  return id;
}

export function completeApiRequest(id: string, httpStatus: number): void {
  settleRequest(id, { status: "success", httpStatus });
}

export function failApiRequest(
  id: string,
  error: unknown,
  httpStatus?: number,
): void {
  const normalized = error instanceof Error ? error.message : String(error);
  settleRequest(id, { status: "error", httpStatus, error: normalized });
}

export function retryApiRequest(
  id: string,
  error: unknown,
  httpStatus: number,
): void {
  const normalized = error instanceof Error ? error.message : String(error);
  settleRequest(id, { status: "retrying", httpStatus, error: normalized });
}

export function cancelApiRequest(id: string): void {
  settleRequest(id, { status: "cancelled" });
}

export function clearRequestLog(): void {
  publish([]);
}

export function getRequestLogSnapshot(): RequestLogSnapshot {
  return snapshot;
}

export function resetRequestLog(): void {
  sequence = 0;
  snapshot = { entries: [], updatedAt: 0 };
  notify();
}

export function summarizeRequestBody(body?: string): string | undefined {
  if (!body) return undefined;
  try {
    const formatted = JSON.stringify(
      JSON.parse(body),
      (key, value) => (SENSITIVE_KEY.test(key) ? "[REDACTED]" : value),
      2,
    );
    return truncate(formatted);
  } catch {
    return truncate(body);
  }
}

export function describeApiRequest(path: string, body?: string): string {
  const pathname = path.split("?", 1)[0];
  if (pathname.endsWith("/portfolio-analytics/runtime/status")) {
    const waitFor = new URL(path, "http://debug.local").searchParams.get("wait_for");
    return waitFor === "pricing" ? "Pricing runtime readiness" : "Runtime warmup";
  }
  if (pathname.endsWith("/portfolio-analytics/snapshot")) {
    const sections = requestSections(body);
    if (sections.length) {
      const coreSections = new Set([
        "overview",
        "holdings",
        "performance",
        "token_exposures",
        "relative",
      ]);
      const pricingSections = new Set([
        "exposures",
        "maturity_exposures",
        "diagnostics",
      ]);
      if (sections.every((section) => coreSections.has(section))) {
        return `Core snapshot · ${sections.join(", ")}`;
      }
      if (sections.every((section) => pricingSections.has(section))) {
        return `Pricing snapshot · ${sections.join(", ")}`;
      }
      return `Portfolio snapshot · ${sections.join(", ")}`;
    }
    return "Complete portfolio snapshot";
  }
  if (pathname.endsWith("/portfolio-analytics/market-data-sets")) {
    return "Pricing market-data sets";
  }
  return redactDebugPath(path);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function requestSections(body?: string): string[] {
  if (!body) return [];
  try {
    const payload = JSON.parse(body) as { sections?: unknown };
    return Array.isArray(payload.sections)
      ? payload.sections.filter((section): section is string => typeof section === "string")
      : [];
  } catch {
    return [];
  }
}

function settleRequest(
  id: string,
  result: Pick<RequestLogEntry, "status"> &
    Partial<Pick<RequestLogEntry, "httpStatus" | "error">>,
): void {
  const finishedAt = Date.now();
  publish(
    snapshot.entries.map((entry) =>
      entry.id === id
        ? {
            ...entry,
            ...result,
            finishedAt,
            durationMs: Math.max(0, finishedAt - entry.startedAt),
          }
        : entry,
    ),
  );
}

function publish(entries: RequestLogEntry[]): void {
  snapshot = { entries, updatedAt: Date.now() };
  notify();
}

function notify(): void {
  for (const listener of listeners) listener();
}

function redactDebugPath(path: string): string {
  try {
    const url = new URL(path, "http://debug.local");
    for (const key of url.searchParams.keys()) {
      if (SENSITIVE_KEY.test(key)) url.searchParams.set(key, "[REDACTED]");
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return path;
  }
}

function truncate(value: string): string {
  if (value.length <= MAX_BODY_LENGTH) return value;
  return `${value.slice(0, MAX_BODY_LENGTH)}\n… truncated`;
}
