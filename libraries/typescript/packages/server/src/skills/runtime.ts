import {
  INVALID_PARAMS,
  PROTOCOL_VERSION_META_KEY,
  ProtocolError,
  type McpServer,
  type ServerContext,
  type StandardSchemaV1,
} from "@modelcontextprotocol/server";

import type { SkillsSnapshot } from "./types.js";

function schema<T>(
  validateValue: (value: unknown) => T
): StandardSchemaV1<unknown, T> {
  return {
    "~standard": {
      version: 1,
      vendor: "mcp-use",
      validate(value) {
        try {
          return { value: validateValue(value) };
        } catch (error) {
          return {
            issues: [
              {
                message: error instanceof Error ? error.message : String(error),
              },
            ],
          };
        }
      },
    },
  };
}

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("params must be an object");
  }
  return value as Record<string, unknown>;
}

const listParams = schema<{ cursor?: string }>((value) => {
  const params = object(value);
  const cursor = params["cursor"];
  if (cursor !== undefined && typeof cursor !== "string") {
    throw new TypeError("cursor must be a string");
  }
  return cursor === undefined ? {} : { cursor };
});
const uriParams = schema<{ uri: string; cursor?: string }>((value) => {
  const params = object(value);
  if (typeof params["uri"] !== "string") {
    throw new TypeError("uri must be a string");
  }
  if (params["cursor"] !== undefined && typeof params["cursor"] !== "string") {
    throw new TypeError("cursor must be a string");
  }
  return {
    uri: params["uri"],
    ...(typeof params["cursor"] === "string" && { cursor: params["cursor"] }),
  };
});
const anyResult = schema<Record<string, unknown>>((value) => object(value));

function decodePathSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Default SEP-2549 / SEP-2640 cache hints for skill catalog responses.
 *
 * `ttlMs: 0` keeps development reloads immediately visible while satisfying
 * the non-negative integer contract, and `cacheScope: "private"` ensures shared
 * intermediaries never reuse responses across authorization contexts.
 */
const DEFAULT_SKILLS_CACHE_HINT = {
  ttlMs: 0,
  cacheScope: "private",
} as const;

/**
 * Cache hints for one skills response.
 *
 * `ttlMs` and `cacheScope` exist only from protocol revision 2026-07-28, which
 * carries the revision in every request's `_meta` envelope. Requests on
 * earlier, `initialize`-negotiated revisions get no hints, matching how the
 * SDK fills these fields for base-protocol methods. The SDK declares the
 * envelope as `{}`, so it is read here as a plain record.
 */
function cacheHintFor(
  ctx: ServerContext
): typeof DEFAULT_SKILLS_CACHE_HINT | Record<string, never> {
  const envelope = ctx.mcpReq.envelope as Record<string, unknown> | undefined;
  return envelope?.[PROTOCOL_VERSION_META_KEY] === undefined
    ? {}
    : DEFAULT_SKILLS_CACHE_HINT;
}

/**
 * Register SEP-2640 handlers and skill resources on one SDK server.
 *
 * @param server - Fresh request-scoped SDK server.
 * @param snapshot - Immutable skill metadata and contents.
 *
 * @internal
 */
export function registerSkillsRuntime(
  server: McpServer,
  snapshot: SkillsSnapshot
): void {
  const skills = new Map(snapshot.skills.map((skill) => [skill.uri, skill]));
  for (const resource of snapshot.resources) {
    server.registerResource(
      resource.uri,
      resource.uri,
      { title: resource.name, mimeType: resource.mimeType },
      async () => ({
        contents: [
          {
            uri: resource.uri,
            mimeType: resource.mimeType,
            ...(resource.text !== undefined
              ? { text: resource.text }
              : { blob: resource.blob }),
          },
        ],
      })
    );
  }

  server.server.setRequestHandler(
    "skills/list",
    { params: listParams, result: anyResult },
    async (_params, ctx) => ({
      skills: snapshot.skills,
      ...cacheHintFor(ctx),
    })
  );
  server.server.setRequestHandler(
    "skills/get",
    { params: uriParams, result: anyResult },
    async ({ uri }, ctx) => {
      const skill = skills.get(uri);
      if (skill === undefined) {
        throw new ProtocolError(INVALID_PARAMS, `Unknown skill: ${uri}`);
      }
      return {
        skill,
        ...cacheHintFor(ctx),
      };
    }
  );
  server.server.setRequestHandler(
    "resources/directory/read",
    { params: uriParams, result: anyResult },
    async ({ uri }, ctx) => {
      const normalized = uri.replace(/\/$/, "");
      const knownDirectories = new Set(
        snapshot.directories.map((item) => item.uri)
      );
      const prefix = `${normalized}/`;
      const children = new Map<
        string,
        { uri: string; name: string; mimeType: string }
      >();
      for (const resource of snapshot.resources) {
        if (!resource.uri.startsWith(prefix)) continue;
        const remainder = resource.uri.slice(prefix.length);
        const [name] = remainder.split("/");
        if (name === undefined || name === "") continue;
        const childUri = `${normalized}/${name}`;
        children.set(childUri, {
          uri: childUri,
          name: decodePathSegment(name),
          mimeType: remainder.includes("/")
            ? "inode/directory"
            : resource.mimeType,
        });
      }
      for (const directory of snapshot.directories) {
        if (!directory.uri.startsWith(prefix)) continue;
        const remainder = directory.uri.slice(prefix.length);
        if (remainder === "" || remainder.includes("/")) continue;
        children.set(directory.uri, {
          uri: directory.uri,
          name: directory.name,
          mimeType: "inode/directory",
        });
      }
      if (!knownDirectories.has(normalized)) {
        throw new ProtocolError(
          INVALID_PARAMS,
          `Unknown skill directory: ${uri}`
        );
      }
      return {
        resources: [...children.values()].sort((left, right) =>
          left.uri.localeCompare(right.uri)
        ),
        ...cacheHintFor(ctx),
      };
    }
  );
}
