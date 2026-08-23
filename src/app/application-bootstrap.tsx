import { Check, Circle, CircleAlert, LoaderCircle } from "lucide-react";
import {
  StrictMode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { RouterProvider } from "react-router-dom";

import { router } from "@/app/router";
import {
  API_CONNECTION_INTERRUPTED_EVENT,
  ApiConfigurationError,
  validateApiTransportConfiguration,
} from "@/lib/api/client";
import type { ApiConnectionInterruptedDetail } from "@/lib/api/client";
import {
  resetMarketsRuntimeReadiness,
  useMarketsRuntimeStatus,
  waitForPricingRuntime,
} from "@/lib/runtime/markets-runtime";
import type { RuntimeProgressStage, RuntimeStatus } from "@/lib/api/types";

const RUNTIME_STARTUP_TIMEOUT_MS = 10 * 60 * 1000;
const RUNTIME_RETRY_INTERVAL_MS = 30 * 1000;

type RuntimeWaiter = (signal?: AbortSignal) => Promise<unknown>;

export function ApplicationBootstrap({
  fastApiResourceReleaseUid = import.meta.env.VITE_FASTAPI_RESOURCE_RELEASE_UID,
  standaloneApiProxy = import.meta.env.VITE_STANDALONE_API_PROXY,
  runtimeWaiter = waitForPricingRuntime,
  runtimeTimeoutMs = RUNTIME_STARTUP_TIMEOUT_MS,
  runtimeRetryMs = RUNTIME_RETRY_INTERVAL_MS,
}: {
  fastApiResourceReleaseUid?: string;
  standaloneApiProxy?: string;
  runtimeWaiter?: RuntimeWaiter;
  runtimeTimeoutMs?: number;
  runtimeRetryMs?: number;
}) {
  try {
    validateApiTransportConfiguration(fastApiResourceReleaseUid, standaloneApiProxy);
  } catch (error) {
    const message = error instanceof ApiConfigurationError
      ? error.message
      : "The application environment could not be validated.";
    return <StartupConfigurationError message={message} />;
  }

  return (
    <StrictMode>
      <RuntimeReadinessGate
        retryMs={runtimeRetryMs}
        timeoutMs={runtimeTimeoutMs}
        waitForRuntime={runtimeWaiter}
      >
        <RouterProvider router={router} />
      </RuntimeReadinessGate>
    </StrictMode>
  );
}

export function RuntimeReadinessGate({
  children,
  waitForRuntime,
  timeoutMs,
  retryMs,
}: {
  children: ReactNode;
  waitForRuntime: RuntimeWaiter;
  timeoutMs: number;
  retryMs: number;
}) {
  const runtime = useMarketsRuntimeStatus();
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);
  const readyRef = useRef(ready);
  const reconnectingRef = useRef(false);

  useLayoutEffect(() => {
    readyRef.current = ready;
    if (ready) reconnectingRef.current = false;
  }, [ready]);

  useEffect(() => {
    const reconnect = (event: Event) => {
      if (!readyRef.current || reconnectingRef.current) return;
      reconnectingRef.current = true;
      const detail = (event as CustomEvent<ApiConnectionInterruptedDetail>).detail;
      resetMarketsRuntimeReadiness();
      setReady(false);
      setFailure(null);
      setRetryMessage(detail.message);
      setAttempt((value) => value + 1);
    };
    window.addEventListener(API_CONNECTION_INTERRUPTED_EVENT, reconnect);
    return () => window.removeEventListener(API_CONNECTION_INTERRUPTED_EVENT, reconnect);
  }, []);

  useEffect(() => {
    let active = true;
    let lastError: string | null = null;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      if (!active) return;
      active = false;
      controller.abort();
      resetMarketsRuntimeReadiness();
      setFailure(
        `The analytics runtime did not become ready within 10 minutes${
          lastError ? `: ${lastError}` : "."
        }`,
      );
    }, timeoutMs);

    const prepare = async () => {
      while (active) {
        try {
          await waitForRuntime(controller.signal);
          if (!active) return;
          window.clearTimeout(timeout);
          setRetryMessage(null);
          setReady(true);
          return;
        } catch (error) {
          if (!active || controller.signal.aborted) return;
          lastError = error instanceof Error ? error.message : String(error);
          resetMarketsRuntimeReadiness();
          setRetryMessage(`Backend runtime is unavailable. Retrying in 30 seconds: ${lastError}`);
          try {
            await waitForRetry(retryMs, controller.signal);
          } catch {
            return;
          }
        }
      }
    };

    void prepare();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt, retryMs, timeoutMs, waitForRuntime]);

  if (ready) return children;

  if (failure) {
    return (
      <main className="startup-runtime-gate" data-state="error" role="alert">
        <section>
          <span className="startup-runtime-eyebrow">Runtime unavailable</span>
          <h1>Analytics could not start</h1>
          <p>{failure}</p>
          <button
            className="button"
            type="button"
            onClick={() => {
              resetMarketsRuntimeReadiness();
              setReady(false);
              setFailure(null);
              setRetryMessage(null);
              setAttempt((value) => value + 1);
            }}
          >
            Retry startup
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="startup-runtime-gate" role="status" aria-live="polite">
      <section>
        <header className="startup-runtime-header">
          <LoaderCircle aria-hidden="true" className="startup-runtime-spinner" size={24} />
          <div>
            <span className="startup-runtime-eyebrow">Runtime startup</span>
            <h1>Preparing analytics</h1>
          </div>
        </header>
        <p className="startup-runtime-message">{runtime.message}</p>
        {retryMessage ? <p className="startup-runtime-retry">{retryMessage}</p> : null}
        <RuntimeProgress stages={runtime.stages} />
      </section>
    </main>
  );
}

function RuntimeProgress({ stages }: { stages: RuntimeProgressStage[] }) {
  if (!stages.length) {
    return <p className="startup-runtime-discovery">Discovering runtime schema batches.</p>;
  }
  return (
    <ol className="startup-runtime-progress" aria-label="Runtime attachment progress">
      {stages.map((stage) => {
        const showModels = stage.status === "starting" || stage.status === "error";
        return (
          <li data-status={stage.status} key={stage.key}>
            <div className="startup-runtime-stage">
              <RuntimeStageIcon status={stage.status} />
              <div className="startup-runtime-stage-copy">
                <strong>{stage.label}</strong>
                <small>{stage.detail}</small>
              </div>
              <span className="startup-runtime-stage-state">
                {runtimeStageLabel(stage.status)}
                {stage.elapsed_seconds != null
                  ? ` · ${formatElapsedSeconds(stage.elapsed_seconds)}`
                  : ""}
              </span>
            </div>
            {showModels && stage.models.length ? (
              <ul className="startup-runtime-models" aria-label={`${stage.label} schemas`}>
                {stage.models.map((model) => <li key={model}>{model}</li>)}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function RuntimeStageIcon({ status }: { status: RuntimeStatus }) {
  if (status === "ready") return <Check aria-hidden="true" size={15} />;
  if (status === "starting") {
    return <LoaderCircle aria-hidden="true" className="startup-runtime-spinner" size={15} />;
  }
  if (status === "error") return <CircleAlert aria-hidden="true" size={15} />;
  return <Circle aria-hidden="true" size={15} />;
}

function runtimeStageLabel(status: RuntimeStatus): string {
  if (status === "ready") return "Attached";
  if (status === "starting") return "Attaching";
  if (status === "error") return "Failed";
  return "Waiting";
}

function formatElapsedSeconds(value: number): string {
  if (value < 60) return `${value.toFixed(1)}s`;
  const minutes = Math.floor(value / 60);
  return `${minutes}m ${Math.round(value % 60)}s`;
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

function StartupConfigurationError({ message }: { message: string }) {
  return (
    <main className="startup-configuration-error" role="alert">
      <section>
        <span>Configuration required</span>
        <h1>Application API is not configured</h1>
        <p>{message}</p>
        <p>
          Configure <code>VITE_FASTAPI_RESOURCE_RELEASE_UID</code> for an embedded build or use
          the explicit standalone API proxy during local development.
        </p>
      </section>
    </main>
  );
}
