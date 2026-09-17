import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import {
  createStaticSiteIframeClient,
  type StaticSiteIframeClient,
} from "@dev-mainsequence/command-center-sdk/embed";

import { useSessionStore } from "@/stores/session-store";
import { useActiveUniverseStore } from "@/lib/universe/active-universe-store";
import type { ActivePortfolioUniverse } from "@/lib/universe/model";
import {
  COMMAND_CENTER_BACKEND_REQUEST_TIMEOUT_MS,
  COMMAND_CENTER_CHANNEL,
  COMMAND_CENTER_CONTEXT_VERSION,
  configuredCommandCenterOrigin,
} from "@/lib/embed/command-center-context";

type EmbedMessage = {
  channel?: string;
  version?: number;
  type?: string;
  payload?: Record<string, unknown>;
};

let staticSiteIframeClient: StaticSiteIframeClient | null = null;

export function initializeCommandCenterEmbed(): () => void {
  if (staticSiteIframeClient) return () => undefined;

  if (window.parent === window) {
    useSessionStore.getState().initialize({ parentOrigin: null, userUid: null, user: null });
    return () => undefined;
  }

  const parentOrigin = configuredCommandCenterOrigin();
  if (!parentOrigin) {
    useSessionStore.getState().initialize({ parentOrigin: null, userUid: null, user: null });
    console.warn(
      "Embedded mode requires VITE_COMMAND_CENTER_ORIGIN; Command Center theme context is unavailable.",
    );
    return () => undefined;
  }

  const client = createStaticSiteIframeClient({
    channel: COMMAND_CENTER_CHANNEL,
    hostOrigin: parentOrigin,
    parentWindow: window.parent,
    credentialRequestTimeoutMs: COMMAND_CENTER_BACKEND_REQUEST_TIMEOUT_MS,
    webSocketTicketRequestTimeoutMs: COMMAND_CENTER_BACKEND_REQUEST_TIMEOUT_MS,
    onContext: ({ themeId, themeMode, userUid }) => {
      useSessionStore.getState().initialize({
        parentOrigin,
        theme: themeMode,
        themeId,
        userUid,
        user: userUid
          ? { id: userUid, uid: userUid, user_uid: userUid }
          : null,
      });
      postCurrentEmbedState();
    },
    onProtocolError: (message) => console.warn(`Command Center iframe protocol: ${message}`),
  });
  staticSiteIframeClient = client;

  const handleMessage = (event: MessageEvent<unknown>) => client.handleMessage(event);
  window.addEventListener("message", handleMessage);
  client.announceReady();

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    window.removeEventListener("message", handleMessage);
    window.removeEventListener("pagehide", dispose);
    client.dispose();
    if (staticSiteIframeClient === client) staticSiteIframeClient = null;
  };
  window.addEventListener("pagehide", dispose, { once: true });
  return dispose;
}

export function getStaticSiteIframeClient(): StaticSiteIframeClient | null {
  return staticSiteIframeClient;
}

export function EmbedBridge(): null {
  const { pathname } = useLocation();
  const activeUniverse = useActiveUniverseStore((state) => state.activeUniverse);

  useEffect(() => {
    postToParent("navigation", { path: pathname });
  }, [pathname]);

  useEffect(() => {
    postActiveUniverse(activeUniverse);
  }, [activeUniverse]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      postDocumentHeight();
    });
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);

  return null;
}

function postCurrentEmbedState(): void {
  postToParent("navigation", { path: window.location.pathname });
  postActiveUniverse(useActiveUniverseStore.getState().activeUniverse);
  postDocumentHeight();
}

function postActiveUniverse(
  activeUniverse: ActivePortfolioUniverse | null,
): void {
  postToParent("active-portfolio-universe", {
    revision: activeUniverse?.revision ?? null,
    groups: activeUniverse?.groups ?? [],
    portfolioMode: activeUniverse?.portfolioMode ?? "all-group-portfolios",
    portfolios: activeUniverse?.portfolios ?? [],
  });
}

function postDocumentHeight(): void {
  postToParent("resize", {
    height: Math.ceil(document.documentElement.getBoundingClientRect().height),
  });
}

export function postToParent(type: string, payload: Record<string, unknown> = {}): void {
  if (typeof window === "undefined" || window.parent === window) return;
  const origin = useSessionStore.getState().parentOrigin;
  if (!origin) return;
  window.parent.postMessage(message(type, payload), origin);
}

function message(type: string, payload: Record<string, unknown>): EmbedMessage {
  return {
    channel: COMMAND_CENTER_CHANNEL,
    version: COMMAND_CENTER_CONTEXT_VERSION,
    type,
    payload,
  };
}
