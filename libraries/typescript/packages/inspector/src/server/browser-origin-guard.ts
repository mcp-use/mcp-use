import type { Context, MiddlewareHandler } from "hono";
import { isAllowedOrigin, normalizeOrigin } from "./proxy/oauth-proxy.js";

/**
 * `Sec-Fetch-Site` values a request without an `Origin` header may carry:
 * a same-origin page, or the user typing the URL. `same-site` is rejected
 * because every port on localhost counts as the same site.
 */
const TRUSTED_FETCH_SITES = new Set(["same-origin", "none"]);

/**
 * Whether a request to the Inspector API comes from the Inspector's own page,
 * an explicitly allowed origin, or a non-browser client.
 *
 * With an `Origin` header the decision rests on it alone (`null` is never
 * allowed). Without one, browsers still send `Sec-Fetch-Site`, and anything
 * other than same-origin or user-initiated is rejected. Requests with neither
 * header come from non-browser clients (CLI health checks, webhook senders),
 * which are not subject to cross-site forgery.
 */
export function isTrustedBrowserRequest(
  c: Context,
  allowedOrigins: ReadonlySet<string>
): boolean {
  const origin = c.req.header("Origin");
  if (origin !== undefined) {
    return isAllowedOrigin(origin, c, allowedOrigins);
  }
  const fetchSite = c.req.header("Sec-Fetch-Site");
  return (
    fetchSite === undefined || TRUSTED_FETCH_SITES.has(fetchSite.toLowerCase())
  );
}

/**
 * Middleware rejecting cross-origin browser requests with 403 before any
 * handler runs, including CORS preflights. Without it, any page the developer
 * visits could drive the proxy into their local services.
 */
export function browserOriginGuard(
  allowedOrigins: readonly string[] = []
): MiddlewareHandler {
  const allowed = new Set(allowedOrigins.map(normalizeOrigin));
  return async (c, next) => {
    if (!isTrustedBrowserRequest(c, allowed)) {
      return c.json({ error: "Cross-origin request not allowed" }, 403);
    }
    await next();
  };
}
