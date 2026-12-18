import {
  localhostAllowedHostnames,
  validateHostHeader,
} from "@modelcontextprotocol/server";
import { Hono, type MiddlewareHandler } from "hono";
import { isIP } from "node:net";
import { registerInspectorShell } from "./inspector-shell.js";
import { registerInspectorProxyRoutes } from "./proxy-routes.js";

type Env = Readonly<Record<string, string | undefined>>;

const LOOPBACK_HOSTNAMES = new Set(["localhost", "::1"]);
const WILDCARD_HOSTS = new Set(["0.0.0.0", "::"]);

/** A listen address as Node expects it: lowercase, without URL-style brackets. */
export function stripBrackets(host: string): string {
  return host.toLowerCase().replace(/^\[|\]$/g, "");
}

/** Whether a listen address only accepts connections from this machine. */
export function isLoopbackBindHost(host: string): boolean {
  const address = stripBrackets(host);
  return (
    LOOPBACK_HOSTNAMES.has(address) ||
    (isIP(address) === 4 && address.startsWith("127."))
  );
}

/**
 * DNS-rebinding protection for a loopback listener: a page on an attacker's
 * domain that resolves to 127.0.0.1 is same-origin with itself, so Origin
 * checks cannot catch it; the Host header still names the attacker's domain.
 */
export function loopbackHostGuard(bindHost?: string): MiddlewareHandler {
  const allowedHostnames = localhostAllowedHostnames();
  // A bind such as 127.0.0.2 is only reachable by its own address.
  if (bindHost !== undefined) {
    const address = stripBrackets(bindHost);
    allowedHostnames.push(address.includes(":") ? `[${address}]` : address);
  }
  return async (c, next) => {
    const result = validateHostHeader(c.req.header("Host"), allowedHostnames);
    if (!result.ok) {
      return c.json({ error: "Host not allowed" }, 403);
    }
    await next();
  };
}

/** Whether a listen address accepts connections on every interface. */
export function isWildcardBindHost(host: string): boolean {
  return WILDCARD_HOSTS.has(stripBrackets(host));
}

/**
 * Listen address for the standalone Inspector: `--host`, then
 * `INSPECTOR_HOST`, then `::` under `NODE_ENV=production` (hosted deployments
 * such as the Docker image), otherwise `127.0.0.1`. `::` accepts IPv4 and
 * IPv6 connections on every interface.
 */
export function resolveStandaloneHost(
  hostFlag: string | undefined,
  env: Env
): string {
  const explicit = hostFlag?.trim() || env.INSPECTOR_HOST?.trim();
  if (explicit) return explicit;
  return env.NODE_ENV === "production" ? "::" : "127.0.0.1";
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

  if (isLoopbackBindHost(options.host)) {
    app.use("*", loopbackHostGuard(options.host));
  }

  registerInspectorProxyRoutes(app, {
    autoConnectUrl: options.autoConnectUrl,
    allowedOrigins: options.allowedOrigins,
    oauthProxyAllowLoopback: options.allowLoopback,
  });

  registerInspectorShell(app, {
    inspectorMode: "standalone",
    manufactChatUrl: options.manufactChatUrl,
  });

  return app;
}
