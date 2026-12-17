import { Hono } from "hono";
import { registerInspectorProxyRoutes } from "./proxy-routes.js";

/**
 * Hono app for inspector dev API routes (MCP proxy + OAuth BFF). The Vite
 * plugin serves it on the UI's own origin, so no CORS is needed.
 */
export function createDevApiApp(): Hono {
  const app = new Hono();

  registerInspectorProxyRoutes(app, {
    oauthProxyAllowedOrigins: [],
    oauthProxyAllowLoopback: true,
  });

  return app;
}
