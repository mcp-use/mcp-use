/** Experimental Skills over MCP extension identifier. */
export const SKILLS_EXTENSION_ID = "io.modelcontextprotocol/skills" as const;

/** One immutable resource advertised by a remote skill. */
export interface SkillResource {
  /** Absolute MCP resource URI. */
  uri: string;
  /** SHA-256 digest of the raw resource bytes. */
  digest: string;
}

/** One skill catalog entry returned by `skills/list` or `skills/get`. */
export interface Skill {
  /** URI of the skill's root `SKILL.md`. */
  uri: string;
  /** Verbatim parsed YAML frontmatter. */
  frontmatter: Record<string, unknown>;
  /** Complete resource manifest when the server exposes a static skill. */
  resources?: SkillResource[];
}

/** Cache-scope marker defined by SEP-2549 / SEP-2640. */
export type SkillCacheScope = "private" | "public";

/** Paginated result returned by `skills/list`. */
export interface SkillsListResult {
  /** Skills on this page, in server order. */
  skills: Skill[];
  /** Cursor for the next page, absent on the final page. */
  nextCursor?: string;
  /** Freshness hint in milliseconds indicating how long clients may cache this result. */
  ttlMs?: number;
  /** Intended cache scope (`"private"` or `"public"`) for this result. */
  cacheScope?: SkillCacheScope;
}

/** Result returned by `skills/get`. */
export interface SkillGetResult {
  /** The requested skill. */
  skill: Skill;
  /** Freshness hint in milliseconds indicating how long clients may cache this result. */
  ttlMs?: number;
  /** Intended cache scope (`"private"` or `"public"`) for this result. */
  cacheScope?: SkillCacheScope;
}

/** One child returned by `resources/directory/read`. */
export interface SkillDirectoryEntry {
  /** Resource URI of the child. */
  uri: string;
  /** Display name of the child when the server provides one. */
  name?: string;
  /** MIME type of the child when the server provides one. */
  mimeType?: string;
}

/** Paginated result returned by `resources/directory/read`. */
export interface SkillDirectoryReadResult {
  /** Directory children on this page, in server order. */
  resources: SkillDirectoryEntry[];
  /** Cursor for the next page, absent on the final page. */
  nextCursor?: string;
  /** Freshness hint in milliseconds indicating how long clients may cache this result. */
  ttlMs?: number;
  /** Intended cache scope (`"private"` or `"public"`) for this result. */
  cacheScope?: SkillCacheScope;
}
