import type { MiddlewareHandler } from "hono";
import { cors } from "hono/cors";

/** Validate a configured origin before accepting requests. */
export function normalizeOrigin(value: string): string {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(`Expected an HTTP(S) origin: ${value}`);
  }
  return url.origin;
}

/** Compare against the public URL when a reverse proxy terminates TLS. */
function isTrustedBrowserRequest(
  request: Request,
  allowed: ReadonlySet<string>
): boolean {
  const { headers } = request;
  const origin = headers.get("Origin");
  if (origin === null) {
    // Non-browser clients omit both headers. Same-site includes other ports.
    const site = headers.get("Sec-Fetch-Site")?.toLowerCase();
    return site === undefined || site === "same-origin" || site === "none";
  }

  if (allowed.has(origin)) return true;

  const url = new URL(request.url);
  const host =
    headers.get("X-Forwarded-Host")?.split(",")[0]?.trim() || url.host;
  const proto =
    headers.get("X-Forwarded-Proto")?.split(",")[0]?.trim() ||
    url.protocol.slice(0, -1);
  try {
    return origin !== "null" && origin === new URL(`${proto}://${host}`).origin;
  } catch {
    return false;
  }
}

// Reflect only origins that passed the guard. Expose MCP session headers.
const apiCors = cors({
  origin: (origin) => origin || null,
  exposeHeaders: ["*"],
  allowHeaders: [
    "Authorization",
    "Content-Type",
    "Accept",
    "X-Target-URL",
    "X-MCP-Target",
    "Mcp-Session-Id",
    "mcp-protocol-version",
    "X-Server-Id",
    "X-Requested-With",
  ],
});

/** Reject untrusted requests before handling preflight or contacting upstream. */
export function browserOriginGuard(
  allowedOrigins: readonly string[] = []
): MiddlewareHandler {
  const allowed = new Set(allowedOrigins.map(normalizeOrigin));
  return async (c, next) => {
    if (!isTrustedBrowserRequest(c.req.raw, allowed)) {
      return c.json({ error: "Cross-origin request not allowed" }, 403);
    }
    return apiCors(c, next);
  };
}
