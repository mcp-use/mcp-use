import { Hono } from "hono";
import { registerInspectorShell } from "./inspector-shell.js";
import { registerInspectorProxyRoutes } from "./proxy-routes.js";

type Env = Readonly<Record<string, string | undefined>>;

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1"]);
const WILDCARD_HOSTS = new Set(["0.0.0.0", "::"]);

function stripBrackets(host: string): string {
  return host.toLowerCase().replace(/^\[|\]$/g, "");
}

/** Whether a listen address only accepts connections from this machine. */
export function isLoopbackBindHost(host: string): boolean {
  return LOOPBACK_HOSTNAMES.has(stripBrackets(host));
}

/** Whether a listen address accepts connections on every interface. */
export function isWildcardBindHost(host: string): boolean {
  return WILDCARD_HOSTS.has(stripBrackets(host));
}

/**
 * Listen address for the standalone Inspector: `--host`, then
 * `INSPECTOR_HOST`, then `0.0.0.0` under `NODE_ENV=production` (hosted
 * deployments such as the Docker image), otherwise `127.0.0.1`.
 */
export function resolveStandaloneHost(
  hostFlag: string | undefined,
  env: Env
): string {
  const explicit = hostFlag?.trim() || env.INSPECTOR_HOST?.trim();
  if (explicit) return explicit;
  return env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";
}

/**
 * Whether the proxies may reach loopback targets. Off unless the Inspector is
 * bound to loopback outside production, since proxying to loopback from a
 * network-reachable listener exposes this machine's own services.
 * `INSPECTOR_ALLOW_LOOPBACK` overrides either way.
 */
export function resolveStandaloneAllowLoopback(
  host: string,
  env: Env
): boolean {
  if (env.INSPECTOR_ALLOW_LOOPBACK) {
    return env.INSPECTOR_ALLOW_LOOPBACK === "true";
  }
  return isLoopbackBindHost(host) && env.NODE_ENV !== "production";
}

/** Comma-separated `INSPECTOR_ALLOWED_ORIGINS` as a list of origins. */
export function parseAllowedOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/** Hostname from a `Host` header, without port or IPv6 brackets. */
function hostnameFromHostHeader(host: string | undefined): string | undefined {
  if (!host) return undefined;
  try {
    return stripBrackets(new URL(`http://${host}`).hostname);
  } catch {
    return undefined;
  }
}

export type StandaloneInspectorAppOptions = {
  /** Listen address; a loopback address enables Host-header validation. */
  host: string;
  autoConnectUrl?: string;
  allowLoopback: boolean;
  allowedOrigins?: readonly string[];
  manufactChatUrl?: string;
};

/** Hono app served by the `mcp-inspect` CLI. */
export function createStandaloneInspectorApp(
  options: StandaloneInspectorAppOptions
): Hono {
  const app = new Hono();

  // DNS-rebinding protection: a page on an attacker's domain that resolves to
  // 127.0.0.1 is same-origin with itself, so Origin checks cannot catch it;
  // the Host header still names the attacker's domain.
  if (isLoopbackBindHost(options.host)) {
    app.use("*", async (c, next) => {
      const hostname = hostnameFromHostHeader(c.req.header("Host"));
      if (hostname === undefined || !LOOPBACK_HOSTNAMES.has(hostname)) {
        return c.json({ error: "Host not allowed" }, 403);
      }
      await next();
    });
  }

  registerInspectorProxyRoutes(app, {
    autoConnectUrl: options.autoConnectUrl,
    oauthProxyAllowedOrigins: options.allowedOrigins ?? [],
    oauthProxyAllowLoopback: options.allowLoopback,
  });

  registerInspectorShell(app, {
    inspectorMode: "standalone",
    manufactChatUrl: options.manufactChatUrl,
  });

  return app;
}
