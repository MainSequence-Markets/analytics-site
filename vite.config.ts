import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const defaultFrameAncestors = "'self' http://localhost:* http://127.0.0.1:*";

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  const commandCenterOrigin = exactHttpOrigin(env.VITE_COMMAND_CENTER_ORIGIN);
  const proxy = env.VITE_STANDALONE_API_PROXY?.trim().toLowerCase() === "true"
    ? localApiProxy(env.LOCAL_API_TARGET)
    : undefined;
  const frameAncestors = env.EMBED_FRAME_ANCESTORS?.trim()
    || (commandCenterOrigin ? `'self' ${commandCenterOrigin}` : defaultFrameAncestors);
  const headers = {
    "Content-Security-Policy": `frame-ancestors ${frameAncestors}; base-uri 'self'; object-src 'none'`,
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Content-Type-Options": "nosniff",
  };

  return {
    plugins: [react()],
    resolve: {
      alias: { "@": new URL("./src", import.meta.url).pathname },
    },
    server: {
      host: "127.0.0.1",
      port: 3000,
      strictPort: true,
      headers,
      proxy,
    },
    preview: {
      host: "127.0.0.1",
      port: 3100,
      strictPort: true,
      headers,
      proxy,
    },
  };
});

function exactHttpOrigin(
  raw: string | undefined,
  variableName = "VITE_COMMAND_CENTER_ORIGIN",
): string | null {
  const configured = raw?.trim();
  if (!configured) return null;
  if (configured === "*") throw new Error(`${variableName} cannot be '*'.`);
  const parsed = new URL(configured);
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:")
    || parsed.username
    || parsed.password
    || parsed.pathname !== "/"
    || parsed.search
    || parsed.hash
  ) {
    throw new Error(`${variableName} must be an exact HTTP(S) origin.`);
  }
  return parsed.origin;
}

function localApiProxy(rawTarget: string | undefined) {
  const target = exactHttpOrigin(rawTarget, "LOCAL_API_TARGET");
  if (!target) {
    throw new Error("LOCAL_API_TARGET is required when VITE_STANDALONE_API_PROXY=true.");
  }
  return {
    "/__local_api": {
      target,
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/__local_api/, ""),
    },
  };
}
