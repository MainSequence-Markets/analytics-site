import {
  STATIC_SITE_IFRAME_PROTOCOL_VERSION,
  type StaticSiteIframeChannel,
} from "@dev-mainsequence/command-center-sdk/embed";

export const COMMAND_CENTER_CHANNEL: StaticSiteIframeChannel =
  "mainsequence.analytics-workspace";
export const COMMAND_CENTER_CONTEXT_VERSION = STATIC_SITE_IFRAME_PROTOCOL_VERSION;
// API releases may need more than a minute to cold-start after a deployment. The SDK's
// ten-second default is appropriate for ordinary RPC, but not for release initialization.
export const COMMAND_CENTER_BACKEND_REQUEST_TIMEOUT_MS = 120_000;

export function configuredCommandCenterOrigin(
  raw: string | undefined = import.meta.env.VITE_COMMAND_CENTER_ORIGIN,
): string | null {
  const configured = raw?.trim();
  if (!configured) return null;
  if (configured === "*") {
    throw new Error("VITE_COMMAND_CENTER_ORIGIN must be an exact HTTP(S) origin, not '*'.");
  }
  const parsed = new URL(configured);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("VITE_COMMAND_CENTER_ORIGIN must use HTTP or HTTPS.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("VITE_COMMAND_CENTER_ORIGIN must not contain credentials.");
  }
  return parsed.origin;
}
