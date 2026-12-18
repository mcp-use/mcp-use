import { existsSync, lstatSync } from "node:fs";
import { isAbsolute, relative, resolve, sep, posix } from "node:path";
import type {
  SkillResourceSnapshot,
  SkillsOptions,
  SkillsSnapshot,
} from "./types.js";

/** Optional controls for Node-only skill discovery. */
export interface SkillsDiscoveryOptions {
  /**
   * Recover from independently invalid skills. Production callers leave this
   * unset so discovery remains strict.
   */
  onInvalidSkill?: (error: Error) => void;
  /** Override resource reads, primarily for deterministic failure testing. */
  readResourceFile?: (path: string) => Buffer;
}

function assertSafeDirectory(projectRoot: string, directory: string): string {
  const trimmed = directory.trim();
  if (trimmed === "" || isAbsolute(trimmed)) {
    throw new TypeError(
      "skills.directory must be a non-empty project-relative path"
    );
  }
  const root = resolve(projectRoot);
  const resolved = resolve(root, trimmed);
  const rel = relative(root, resolved);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new TypeError("skills.directory must stay within the project root");
  }
  return resolved;
}

/** Resolve the effective directory watched and read by CLI tooling. */
export function resolveConfiguredSkillsDirectory(
  config: boolean | SkillsOptions | undefined,
  projectRoot: string,
  conventionalDirectory = "skills"
): string | undefined {
  if (config === false) return undefined;
  const directory =
    typeof config === "object" && config?.directory !== undefined
      ? config.directory
      : conventionalDirectory;
  return assertSafeDirectory(projectRoot, directory);
}

function mimeType(path: string): string {
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  return (
    (
      {
        md: "text/markdown",
        txt: "text/plain",
        json: "application/json",
        yaml: "application/yaml",
        yml: "application/yaml",
        js: "text/javascript",
        mjs: "text/javascript",
        cjs: "text/javascript",
        ts: "text/typescript",
        py: "text/x-python",
        sh: "text/x-shellscript",
        html: "text/html",
        css: "text/css",
        csv: "text/csv",
        xml: "application/xml",
        svg: "image/svg+xml",
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        gif: "image/gif",
        webp: "image/webp",
        pdf: "application/pdf",
        zip: "application/zip",
      } as Record<string, string>
    )[extension] ?? "application/octet-stream"
  );
}

/**
 * Discover and validate a static Skills over MCP snapshot from disk.
 *
 * @param config - Convention, explicit disable, or directory override.
 * @param projectRoot - Root against which the directory is resolved.
 * @returns A snapshot, or `undefined` when convention discovery finds no directory.
 * @throws When forced discovery is missing or any discovered skill is invalid.
 *
 * @internal
 */
export async function discoverConfiguredSkills(
  config: boolean | SkillsOptions | undefined,
  projectRoot: string,
  conventionalDirectory = "skills",
  options?: SkillsDiscoveryOptions
): Promise<SkillsSnapshot | undefined> {
  if (config === false) return undefined;
  const forced =
    config === true || (typeof config === "object" && config !== null);
  const skillsRoot = resolveConfiguredSkillsDirectory(
    config,
    projectRoot,
    conventionalDirectory
  )!;
  if (!existsSync(skillsRoot)) {
    if (!forced) return undefined;
    throw new Error(`Skills directory not found: ${skillsRoot}`);
  }
  if (!lstatSync(skillsRoot).isDirectory()) {
    throw new Error(`Skills path is not a directory: ${skillsRoot}`);
  }

  // Load catalog support only when the project has a skills directory.
  const { SkillCatalogError, SkillsExtension } =
    // eslint-disable-next-line import/no-extraneous-dependencies
    await import("@modelcontextprotocol/server/ext/skills");
  const { nodeSkillFiles } =
    // eslint-disable-next-line import/no-extraneous-dependencies
    await import("@modelcontextprotocol/server/ext/skills/node");
  const disk = nodeSkillFiles(skillsRoot);
  const omitted = new Set<string>();
  const contents = new Map<string, Buffer>();
  const roots = new Set<string>();
  const directories = new Set<string>();

  function containingSkill(path: string): string | undefined {
    for (let dir = path; dir && dir !== "."; dir = posix.dirname(dir)) {
      if (roots.has(dir)) return dir;
    }
    return undefined;
  }

  // Embed the exact bytes hashed by SkillsExtension.load, even if a file
  // changes during the build.
  const load = () =>
    SkillsExtension.load(
      {
        async list(dir) {
          const entries = (await disk.list(dir)).filter(
            ({ kind, name }) =>
              kind !== "unsupported" &&
              !name.startsWith(".") &&
              !omitted.has(posix.join(dir, name))
          );
          if (
            entries.some(
              ({ name, kind }) => name === "SKILL.md" && kind === "file"
            )
          )
            roots.add(dir);
          directories.add(dir);
          return entries;
        },
        async read(path) {
          let bytes = contents.get(path);
          if (!bytes) {
            bytes =
              options?.readResourceFile?.(resolve(skillsRoot, path)) ??
              Buffer.from(await disk.read(path));
            contents.set(path, bytes);
          }
          return bytes;
        },
      },
      { strict: true }
    );

  // A bad nested skill must also disappear from its parent's manifest.
  // Rebuild after filtering the failed subtrees only in development.
  let catalog;
  for (;;) {
    roots.clear();
    directories.clear();
    try {
      catalog = await load();
      break;
    } catch (error) {
      if (!(error instanceof SkillCatalogError) || !options?.onInvalidSkill)
        throw error;
      const before = omitted.size;
      for (const { path, message } of error.problems) {
        const root = containingSkill(path);
        if (root || path === "SKILL.md") {
          omitted.add(root ?? path);
          options.onInvalidSkill(new Error(`${path}: ${message}`));
        }
      }
      if (omitted.size === before) throw error;
    }
  }

  if (catalog.entries.length === 0 && omitted.size === 0) {
    console.warn(`[mcp-use] Skills directory is empty: ${skillsRoot}`);
  }

  const resources = new Map<string, SkillResourceSnapshot>();
  const skills = catalog.entries.map(
    ({ uri, frontmatter, resources: manifest }) => {
      if (manifest === "dynamic")
        throw new Error("Cannot embed a dynamic skill");
      for (const { uri: fileUri, digest } of manifest) {
        if (resources.has(fileUri)) continue;
        const path = decodeURIComponent(fileUri.slice("skill://".length));
        const bytes = contents.get(path)!;
        const text = bytes.toString("utf8");
        resources.set(fileUri, {
          uri: fileUri,
          name: posix.basename(path),
          mimeType: mimeType(path),
          digest,
          ...(Buffer.from(text).equals(bytes)
            ? { text }
            : { blob: bytes.toString("base64") }),
        });
      }
      return { uri, frontmatter, resources: manifest };
    }
  );

  const snapshot = {
    skills,
    resources: [...resources.values()].sort((a, b) =>
      a.uri.localeCompare(b.uri)
    ),
    directories: [...directories]
      .filter((dir) => containingSkill(dir) !== undefined)
      .map((dir) => ({
        uri: "skill://" + dir.split("/").map(encodeURIComponent).join("/"),
        name: posix.basename(dir),
      }))
      .sort((a, b) => a.uri.localeCompare(b.uri)),
  };
  // Node and dev servers can reuse the validated catalog. JSON snapshots
  // include only the portable files and metadata needed by deployed servers.
  return Object.defineProperty(snapshot, Symbol.for("mcp-use.skillsCatalog"), {
    value: catalog,
  });
}
