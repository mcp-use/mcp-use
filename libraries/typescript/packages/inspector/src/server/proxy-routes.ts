import type { Hono } from "hono";
import { RateLimiterMemory } from "rate-limiter-flexible";
import { browserOriginGuard } from "./browser-origin-guard.js";
import { ResourceChallenges } from "./proxy/resource-challenges.js";
import { mountEventsInbox } from "./events-inbox.js";
import { mountMcpProxy, mountOAuthProxy } from "./proxy/index.js";
import {
  inspectorApiRateLimit,
  INSPECTOR_API_RATE_LIMIT,
  INSPECTOR_RATE_LIMIT_WINDOW_SECONDS,
} from "./rate-limit.js";

export interface InspectorOriginOptions {
  /** Additional browser origins allowed to use the Inspector API. */
  allowedOrigins?: readonly string[];
  /** @deprecated Use `allowedOrigins` instead. */
  oauthProxyAllowedOrigins?: readonly string[];
}

export type InspectorProxyRoutesConfig = InspectorOriginOptions & {
  /** URL passed to the client via config.json for auto-connect. */
  autoConnectUrl?: string | null;
  /** Allow the OAuth BFF to reach loopback servers in local development. */
  oauthProxyAllowLoopback?: boolean;
  /** Mount OAuth BFF routes (default true). */
  oauth?: boolean;
  /** Optional source label for logs when Inspector shares a dev server process. */
  logPrefix?: string;
};

/**
 * Register minimal inspector backend routes: health, MCP CORS proxy, OAuth BFF.
 */
export function registerInspectorProxyRoutes(
  app: Hono,
  config?: InspectorProxyRoutesConfig,
  basePath: string = ""
) {
  const p = (suffix: string) => `${basePath}${suffix}`;
  const allowLoopback = config?.oauthProxyAllowLoopback ?? false;
  const allowedOrigins =
    config?.allowedOrigins ?? config?.oauthProxyAllowedOrigins;
  const mountOAuth = config?.oauth !== false;
  const apiRateLimiter = new RateLimiterMemory({
    points: INSPECTOR_API_RATE_LIMIT,
    duration: INSPECTOR_RATE_LIMIT_WINDOW_SECONDS,
  });

  app.get(p("/inspector/health"), (c) => {
    return c.json({
      status: "ok",
      protocol: "mcp-use-inspector-preview",
      version: 1,
      capabilities: ["view-preview"],
    });
  });

  // Guard inbox management only. Webhook POSTs use signature verification.
  app.use(
    p("/inspector/api/events/inboxes/*"),
    browserOriginGuard(allowedOrigins)
  );
  mountEventsInbox(app, basePath, inspectorApiRateLimit(apiRateLimiter));

  const challenges = mountOAuth ? new ResourceChallenges() : undefined;
  mountMcpProxy(app, {
    challenges,
    path: p("/inspector/api/proxy"),
    allowLoopback,
    allowedOrigins,
    rateLimiter: apiRateLimiter,
    logPrefix: config?.logPrefix,
  });

  if (mountOAuth) {
    mountOAuthProxy(app, {
      challenges,
      basePath: p("/inspector/api/oauth"),
      callbackPath: p("/inspector/oauth/callback"),
      enableLogging: true,
      logPrefix: config?.logPrefix,
      allowedOrigins,
      allowLoopback,
      rateLimiter: apiRateLimiter,
    });
  }

  if (config?.autoConnectUrl !== undefined) {
    const autoConnectUrl = config.autoConnectUrl;
    app.get(p("/inspector/config.json"), (c) => {
      return c.json({ autoConnectUrl: autoConnectUrl ?? null });
    });
  }
}
