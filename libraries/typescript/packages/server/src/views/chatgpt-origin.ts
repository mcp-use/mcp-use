import { hashMcpEndpoint } from "./endpoint-hash.js";

/**
 * Compute the origin ChatGPT serves an app's views from.
 *
 * ChatGPT hosts every view of a remote MCP app at
 * `https://mcp-endpoint-<hash>.web-sandbox.oaiusercontent.com`, where `<hash>`
 * is the first 32 hex characters of the SHA-256 digest of the exact MCP server
 * URL the app is registered with. `_meta.ui.domain` does not select this
 * origin. Use the result wherever the browser checks the view's origin: CORS
 * on routes a view calls with `fetch` and `frame-ancestors` on pages a view
 * embeds. `allowedOrigins` takes hostnames, so pass
 * `new URL(origin).hostname` there.
 *
 * @param mcpEndpoint - The MCP server URL exactly as registered in ChatGPT,
 * including scheme, host, port, path, trailing slash and query, e.g.
 * `"https://example.com/mcp"`. A different spelling yields a different origin.
 * @returns The view origin, e.g.
 * `"https://mcp-endpoint-c3d80a4ed901ee05b21755a88273b4a4.web-sandbox.oaiusercontent.com"`.
 *
 * @example
 * ```ts
 * import { cors } from "hono/cors";
 * import { MCPServer, chatgptViewOrigin } from "mcp-use";
 *
 * const server = new MCPServer({ name: "app", version: "1.0.0" });
 * const chatgptOrigin = await chatgptViewOrigin("https://example.com/mcp");
 *
 * // Scope CORS to the routes views call: the global `cors` option also
 * // governs view assets, which other hosts must still be able to load.
 * server.use("/api/*", cors({ origin: [chatgptOrigin] }));
 * ```
 */
export async function chatgptViewOrigin(mcpEndpoint: string): Promise<string> {
  return `https://mcp-endpoint-${await hashMcpEndpoint(mcpEndpoint)}.web-sandbox.oaiusercontent.com`;
}
