import {
  EXTENSION_ID,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import {
  ResourceNotFoundError,
  type ServerContext,
  type ServerExtension,
} from "@modelcontextprotocol/server";
import { requestClientInfo } from "../context.js";
import type { McpMiddlewareResult } from "../middleware/mcp-middleware.js";
import { applyClaudeResourceDomain } from "./claude-domain.js";
import { resolveViewResourceUri, viewResourceUri } from "./constants.js";
import { synthesizeViewDocument } from "./document.js";
import {
  resolveAssetsBase,
  resolveMcpEndpoint,
  resolveServerOrigin,
} from "./origin.js";
import type { ViewRegistry } from "./registry.js";
import { buildResourceUiMeta } from "./wire.js";

type ReadResult = Promise<McpMiddlewareResult<"resources/read">>;
type ViewReader = (uri: URL, ctx: ServerContext) => ReadResult;
type HookResourceRead = (
  uri: URL,
  ctx: ServerContext,
  read: () => ReadResult,
  view?: { name: string }
) => ReadResult;

/** Register the current build and serve cached view URIs through the same readers. @internal */
export function viewsExtension(
  views: ViewRegistry,
  basePath: string,
  request: Request | undefined,
  hookResourceRead: HookResourceRead
): ServerExtension {
  return {
    id: EXTENSION_ID,
    setup(ctx) {
      const readers = new Map<string, ViewReader>();
      // Dev view documents load Vite modules that only the dev server serves,
      // so an `MCP_ASSETS_URL` CDN prefix (often set in `.env` for production)
      // must not apply to their asset URLs or CSP.
      const assetsBase = (request: Request) =>
        views.dev ? resolveServerOrigin(request) : resolveAssetsBase(request);
      for (const [name, entry] of views.entries) {
        const binding = views.bindings.get(name);
        const { displayModes, preferredDisplayMode } = entry.viewConfig;
        const facts = {
          ...binding?.config,
          displayModes,
          ...(preferredDisplayMode !== undefined && { preferredDisplayMode }),
        };
        const metadata = (request?: Request) =>
          buildResourceUiMeta(facts, {
            ...(request && { request, assetsBase: assetsBase(request) }),
            hmrWs: views.dev,
          });
        const read: ViewReader = (uri, context) => {
          const render = async () => {
            const req = context.http?.req ?? request;
            // Claude hashes the full MCP endpoint, independently of the asset origin.
            const meta = await applyClaudeResourceDomain(
              metadata(req),
              requestClientInfo(context),
              req?.headers.get("user-agent"),
              resolveMcpEndpoint(req, basePath) ?? facts.domain
            );
            const html = synthesizeViewDocument(
              entry,
              req ? assetsBase(req) : "",
              basePath,
              name
            );
            return {
              contents: [
                {
                  uri: uri.href,
                  mimeType: RESOURCE_MIME_TYPE,
                  text: html,
                  _meta: meta,
                },
              ],
            };
          };
          return hookResourceRead(
            uri,
            context,
            render,
            binding ? { name } : undefined
          );
        };

        // registerAppResource's callback excludes input_required, which
        // resources/read middleware can return before rendering the view.
        ctx.mcp.registerResource(
          name,
          viewResourceUri(name, views.buildId),
          {
            mimeType: RESOURCE_MIME_TYPE,
            ...(facts.description !== undefined && {
              description: facts.description,
            }),
            _meta: metadata(request),
          },
          read
        );
        readers.set(name, read);
      }

      // Exact resources and templates win. A host with an older tool catalog
      // receives today's document under the URI it originally requested.
      ctx.use("resources/read", async (req, context, next) => {
        try {
          return await next(req, context);
        } catch (error) {
          if (!(error instanceof ResourceNotFoundError)) throw error;
          const name = resolveViewResourceUri(error.uri, readers.keys());
          const read = name === undefined ? undefined : readers.get(name);
          if (!read) throw error;
          return read(new URL(error.uri), context);
        }
      });
    },
  };
}
