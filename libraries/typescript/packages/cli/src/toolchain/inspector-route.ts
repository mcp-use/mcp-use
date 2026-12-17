/**
 * Shared routing predicate for Inspector mounts on CLI-owned HTTP listeners.
 *
 * The Inspector package owns its Fetch handler; the CLI only decides whether
 * a request belongs to its `<basePath>/inspector` mount.
 */
import { pathUnderBase } from "../base-path.js";

/** Whether a request targets the Inspector mount. */
export function isInspectorRequest(
  request: Request,
  basePath: string
): boolean {
  return isInspectorPath(new URL(request.url).pathname, basePath);
}

/** Whether a URL pathname belongs to the Inspector mount. */
export function isInspectorPath(pathname: string, basePath: string): boolean {
  const inspectorPath = pathUnderBase(basePath, "inspector");
  return pathname === inspectorPath || pathname.startsWith(`${inspectorPath}/`);
}

/**
 * Whether a request is a delivery to the Inspector's MCP Events webhook inbox
 * (`POST <inspector>/api/events/hooks/<id>`): the only Inspector path served
 * through a tunnel, so callbacks from a remote server can reach it.
 */
export function isInspectorEventsHook(
  method: string,
  pathname: string,
  basePath: string
): boolean {
  const prefix = `${pathUnderBase(basePath, "inspector")}/api/events/hooks/`;
  return (
    method.toUpperCase() === "POST" &&
    pathname.startsWith(prefix) &&
    pathname.length > prefix.length
  );
}

/** Whether a URL pathname is an Inspector API route (`<inspector>/api/…`). */
export function isInspectorApiPath(
  pathname: string,
  basePath: string
): boolean {
  return pathname.startsWith(`${pathUnderBase(basePath, "inspector")}/api/`);
}

/**
 * Whether a request to an Inspector API route may proceed: it comes from a
 * page on this listener's own origin, or from a non-browser client.
 *
 * With an `Origin` header, its host must equal the request's host: the first
 * `X-Forwarded-Host` value when a port forwarder set one, otherwise `Host`
 * (validated against DNS rebinding separately). A cross-origin page cannot add
 * `X-Forwarded-Host` without a preflight, which this check rejects. Without one, a
 * browser still sends `Sec-Fetch-Site`, and only `same-origin` or `none`
 * (user-typed URL) pass: `same-site` would admit any other localhost port.
 * `Origin: null` (sandboxed frames) never passes.
 */
export function isSameOriginInspectorApiRequest(headers: {
  origin?: string | undefined;
  host?: string | undefined;
  forwardedHost?: string | undefined;
  secFetchSite?: string | undefined;
}): boolean {
  if (headers.origin !== undefined) {
    const host = headers.forwardedHost?.split(",")[0]?.trim() || headers.host;
    if (!host) return false;
    try {
      return new URL(headers.origin).host.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }
  const site = headers.secFetchSite?.toLowerCase();
  return site === undefined || site === "same-origin" || site === "none";
}
