import {
  getUiCapability,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import type { ClientCapabilities } from "@modelcontextprotocol/server";

/**
 * Whether the client advertises MCP Apps / UI support for this request.
 *
 * True when `capabilities.extensions["io.modelcontextprotocol/ui"]` exists
 * and its `mimeTypes` array includes `text/html;profile=mcp-app`.
 *
 * @remarks
 * This is the client-side check behind `ctx.client.supportsViews()`.
 * Servers list all tools regardless of the client's rendering capabilities.
 */
export function supportsViews(
  capabilities: ClientCapabilities | undefined
): boolean {
  const mimeTypes = getUiCapability(capabilities)?.mimeTypes;
  return Array.isArray(mimeTypes) && mimeTypes.includes(RESOURCE_MIME_TYPE);
}
