import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { API_CONNECTION_INTERRUPTED_EVENT } from "@/lib/api/client";
import { resetMarketsRuntimeReadiness } from "@/lib/runtime/markets-runtime";

import { ApplicationBootstrap, RuntimeReadinessGate } from "./application-bootstrap";

afterEach(() => {
  cleanup();
  resetMarketsRuntimeReadiness();
  vi.useRealTimers();
});

describe("application API configuration", () => {
  it("shows a blocking startup error when no delegated or local transport is configured", () => {
    render(
      <ApplicationBootstrap
        fastApiResourceReleaseUid=""
        standaloneApiProxy="false"
      />,
    );

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Application API is not configured" })).toBeTruthy();
    expect(screen.getByText("VITE_FASTAPI_RESOURCE_RELEASE_UID")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Markets Analytics applications" })).toBeNull();
  });

  it("does not mount application navigation while runtime startup is pending", () => {
    const runtimeWaiter = vi.fn(() => new Promise(() => undefined));

    render(
      <ApplicationBootstrap
        standaloneApiProxy="true"
        runtimeWaiter={runtimeWaiter}
      />,
    );

    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Preparing analytics" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Markets Analytics applications" })).toBeNull();
  });

  it("shows a blocking error after the configured startup timeout", async () => {
    vi.useFakeTimers();
    const runtimeWaiter = vi.fn(() => new Promise(() => undefined));

    render(
      <ApplicationBootstrap
        standaloneApiProxy="true"
        runtimeWaiter={runtimeWaiter}
        runtimeTimeoutMs={100}
      />,
    );
    await vi.advanceTimersByTimeAsync(100);

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Analytics could not start" })).toBeTruthy();
    expect(screen.getByText(/did not become ready within 10 minutes/)).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Markets Analytics applications" })).toBeNull();
  });

  it("returns to the blocking runtime gate when an established API connection fails", async () => {
    let waitAttempt = 0;
    const runtimeWaiter = vi.fn(() => {
      waitAttempt += 1;
      return waitAttempt === 1 ? Promise.resolve() : new Promise(() => undefined);
    });

    render(
      <RuntimeReadinessGate
        retryMs={30_000}
        timeoutMs={600_000}
        waitForRuntime={runtimeWaiter}
      >
        <div>Analytical workspace</div>
      </RuntimeReadinessGate>,
    );

    expect(await screen.findByText("Analytical workspace")).toBeTruthy();
    act(() => {
      window.dispatchEvent(new CustomEvent(API_CONNECTION_INTERRUPTED_EVENT, {
        detail: {
          message: "The application API connection was interrupted. Reconnecting automatically.",
          path: "/workspace/portfolio-analytics/snapshot",
          cause: "Failed to fetch",
        },
      }));
    });

    expect(await screen.findByRole("heading", { name: "Preparing analytics" })).toBeTruthy();
    expect(screen.queryByText("Analytical workspace")).toBeNull();
    await waitFor(() => expect(runtimeWaiter).toHaveBeenCalledTimes(2));
  });
});
