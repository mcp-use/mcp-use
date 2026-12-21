/**
 * Which user a request belongs to. Features that keep state between requests
 * (such as event subscriptions) store the principal as the owner.
 *
 * @internal
 */

import type { AuthInfo } from "@modelcontextprotocol/server";

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/**
 * The owner of a request, or `undefined` when it is not authenticated.
 * mcp-use OAuth providers put the verified claims on `extra.payload`; the
 * canonical form is `iss|sub`. A bare `extra.sub` (custom verifiers) is also
 * accepted, then the mapped `extra.user.id`. The OAuth client is the last
 * resort, for tokens without a user: using it for users would let everyone on
 * one client share state.
 *
 * These strings are persisted. Changing the format orphans stored state.
 *
 * @internal
 */
export function principalOf(
  authInfo: AuthInfo | undefined
): string | undefined {
  const extra = record(authInfo?.extra);
  const payload = record(extra?.payload);
  const sub = payload?.sub ?? extra?.sub;
  if (typeof sub === "string" && sub !== "") {
    const iss = payload?.iss;
    return typeof iss === "string" && iss !== ""
      ? `${iss}|${sub}`
      : `user:${sub}`;
  }
  // A custom provider whose payload has no `sub` still maps a user.
  const id = record(extra?.user)?.id;
  if (typeof id === "string" && id !== "") return `user:${id}`;
  return authInfo?.clientId ? `client:${authInfo.clientId}` : undefined;
}

/**
 * The user ID inside a principal from {@link principalOf}, or `null` when it
 * names an OAuth client instead of a user.
 *
 * @internal
 */
export function userIdOf(principal: string): string | null {
  if (principal.startsWith("user:")) return principal.slice(5);
  if (principal.startsWith("client:")) return null;
  // `iss|sub`: issuers are URLs without `|`; a `sub` may contain one.
  const bar = principal.indexOf("|");
  return bar === -1 ? null : principal.slice(bar + 1);
}
