import type {
  SkillCatalog,
  SkillFileEntry,
} from "@modelcontextprotocol/server/ext/skills";
import type { SkillsSnapshot } from "./types.js";

const catalogKey = Symbol.for("mcp-use.skillsCatalog");

/**
 * Turn build-time files back into a storage adapter for the SDK. Retain
 * empty directories, which a flat file record cannot represent, and derive
 * manifests from the bytes so snapshots built before resource sizes were
 * included also work with verified clients.
 *
 * @internal
 */
export async function loadSkillsCatalog(
  snapshot: SkillsSnapshot & { [catalogKey]?: SkillCatalog }
): Promise<SkillCatalog> {
  if (snapshot[catalogKey]) return snapshot[catalogKey];
  const { SkillsExtension } =
    await import("@modelcontextprotocol/server/ext/skills");
  const directories = new Map<string, Map<string, SkillFileEntry>>();
  const files = new Map<string, Uint8Array>();
  const encoder = new TextEncoder();

  function add(uri: string, kind: "file" | "directory"): string {
    const segments = uri
      .slice("skill://".length)
      .split("/")
      .map(decodeURIComponent);
    let path = "";
    for (const [index, name] of segments.entries()) {
      const entries =
        directories.get(path) ?? new Map<string, SkillFileEntry>();
      entries.set(name, {
        name,
        kind: index === segments.length - 1 ? kind : "directory",
      });
      directories.set(path, entries);
      path = path ? `${path}/${name}` : name;
    }
    return path;
  }

  for (const directory of snapshot.directories) add(directory.uri, "directory");
  for (const file of snapshot.resources) {
    files.set(
      add(file.uri, "file"),
      file.text !== undefined
        ? encoder.encode(file.text)
        : Uint8Array.from(atob(file.blob), (ch) => ch.charCodeAt(0))
    );
  }
  return SkillsExtension.load(
    {
      async list(dir) {
        return [...(directories.get(dir)?.values() ?? [])];
      },
      async read(path) {
        const bytes = files.get(path);
        if (!bytes) throw new Error(`Missing embedded skill file: ${path}`);
        return bytes;
      },
    },
    { strict: true }
  );
}
