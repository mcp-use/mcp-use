import {
  INVALID_PARAMS,
  ProtocolError,
  type McpServer,
  type StandardSchemaV1,
} from "@modelcontextprotocol/server";

import type {
  SkillResourceSnapshot,
  SkillSnapshotEntry,
  SkillsSnapshot,
} from "./types.js";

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

/** Byte length of one snapshot resource's raw content. */
function contentSize(resource: SkillResourceSnapshot): number {
  if (resource.text !== undefined) {
    return new TextEncoder().encode(resource.text).byteLength;
  }
  const blob = resource.blob;
  const padding = blob.endsWith("==") ? 2 : blob.endsWith("=") ? 1 : 0;
  return Math.floor((blob.length * 3) / 4) - padding;
}

const sizedSkillsBySnapshot = new WeakMap<
  SkillsSnapshot,
  SkillSnapshotEntry[]
>();

/**
 * Skill entries whose every resource carries the SEP-2640 `size`.
 *
 * Snapshots from current tooling already carry it. For older snapshots the
 * size is derived from the matching resource content. Snapshots are
 * immutable, so the result is computed once and reused across requests.
 */
function sizedSkills(snapshot: SkillsSnapshot): SkillSnapshotEntry[] {
  const cached = sizedSkillsBySnapshot.get(snapshot);
  if (cached !== undefined) return cached;
  const contents = new Map(
    snapshot.resources.map((resource) => [resource.uri, resource])
  );
  const sized = snapshot.skills.map((skill) => ({
    ...skill,
    resources: skill.resources.map((entry) => {
      if (entry.size !== undefined) return entry;
      const content = contents.get(entry.uri);
      return content === undefined
        ? entry
        : { ...entry, size: content.size ?? contentSize(content) };
    }),
  }));
  sizedSkillsBySnapshot.set(snapshot, sized);
  return sized;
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
  const entries = sizedSkills(snapshot);
  const skills = new Map(entries.map((skill) => [skill.uri, skill]));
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
    async () => ({ skills: entries })
  );
  server.server.setRequestHandler(
    "skills/get",
    { params: uriParams, result: anyResult },
    async ({ uri }) => {
      const skill = skills.get(uri);
      if (skill === undefined) {
        throw new ProtocolError(INVALID_PARAMS, `Unknown skill: ${uri}`);
      }
      return { skill };
    }
  );
  server.server.setRequestHandler(
    "resources/directory/read",
    { params: uriParams, result: anyResult },
    async ({ uri }) => {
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
      };
    }
  );
}
