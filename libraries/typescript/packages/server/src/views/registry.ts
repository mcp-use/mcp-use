import {
  isInputRequiredResult,
  type UriTemplate,
} from "@modelcontextprotocol/server";
import {
  normalizeViewConfig,
  type NormalizedViewConfig,
} from "../react/runtime/view-config.js";
import type { ToolDefinition, ToolResult, ToolViewConfig } from "../tools.js";
import { resolveViewResourceUri, viewResourceUri } from "./constants.js";
import { buildEntrypointMeta, validateEntrypointInput } from "./entrypoints.js";
import type {
  EmbeddedViewAssets,
  ViewManifestEntry,
  ViewRegistrationOptions,
  ViewsManifest,
} from "./types.js";
import { buildToolResultUiMeta, buildToolUiMeta } from "./wire.js";

type ViewEntry = ViewManifestEntry & { viewConfig: NormalizedViewConfig };

/** Build manifest and one-to-one tool bindings shared by all requests. @internal */
export class ViewRegistry {
  /** Normalized manifest used by the view resources and HTTP asset routes. */
  entries: ReadonlyMap<string, ViewEntry> = new Map();
  /** Tool and resource configuration keyed by the unique view name. */
  readonly bindings = new Map<
    string,
    { toolName: string; config: ToolViewConfig }
  >();
  /** Whether a manifest was supplied, even if it contained no views. */
  primed = false;
  /** Enable development asset routes and HMR websocket origins. */
  dev = false;
  /** Production cache key shared by every URI in this build. */
  buildId: string | undefined;
  /** Embedded files supplied instead of filesystem-backed assets. */
  assets: EmbeddedViewAssets | undefined;
  /** Base directory for public files and built view bundles. */
  projectRoot = process.cwd();

  /** Validate and install the build or development manifest once. */
  prime(views: ViewsManifest, options: ViewRegistrationOptions = {}): void {
    if (this.primed) {
      throw new Error(
        "Cannot prime views: the views registry is already primed on this server instance."
      );
    }
    // Validate the entire manifest before committing it so callers can retry.
    const entries = new Map<string, ViewEntry>();
    for (const [name, entry] of Object.entries(views)) {
      try {
        entries.set(name, {
          ...entry,
          viewConfig: normalizeViewConfig(entry.viewConfig),
        });
      } catch (error) {
        throw new Error(
          `View "${name}" has an invalid viewConfig: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error }
        );
      }
    }
    this.entries = entries;
    this.dev = options.dev === true;
    this.buildId = this.dev ? undefined : options.buildId;
    this.assets = options.assets;
    this.projectRoot = options.projectRoot ?? this.projectRoot;
    this.primed = true;
  }

  /** Validate launch inputs and reserve a view for its declaring tool. */
  bind(definition: ToolDefinition): void {
    const view = definition.view;
    if (!view) return;
    validateEntrypointInput(definition);
    if (definition.outputSchema === undefined) {
      throw new Error(
        `Tool "${definition.name}" declares view "${view.name}" but has no outputSchema. ` +
          `View-bound tools require an outputSchema — the view reads structuredContent typed from it. ` +
          `Use outputSchema: z.object({}) for a view that takes no structured output.`
      );
    }
    const existing = this.bindings.get(view.name);
    if (existing) {
      throw new Error(
        `View "${view.name}" is already bound to tool "${existing.toolName}"; ` +
          `tool "${definition.name}" cannot bind the same view. ` +
          `Each view may be bound to one tool.`
      );
    }
    this.bindings.set(view.name, { toolName: definition.name, config: view });
  }

  /** Check bindings after all tools, including provider tools, have registered. */
  validate(): void {
    for (const [name, { toolName }] of this.bindings) {
      if (this.entries.has(name)) continue;
      const reason = this.primed
        ? "which is not in the primed views registry"
        : "but no views were primed";
      throw new Error(
        `Tool "${toolName}" is bound to view "${name}" ${reason}. Run \`mcp-use build\` ` +
          `and deploy the built entry, or in dev let the CLI prime views automatically.`
      );
    }
    for (const name of this.entries.keys()) {
      if (!this.bindings.has(name)) {
        console.warn(
          `[mcp-use] View "${name}" is registered but no tool binds it.`
        );
      }
    }
  }

  /** Allow signed-out reads only when the SDK will serve a tool-bound view. */
  isOpenUri(
    uri: string,
    resourceUris: ReadonlySet<string>,
    templates: readonly UriTemplate[]
  ): boolean {
    if (resourceUris.has(uri)) return false;
    const name = resolveViewResourceUri(uri, this.entries.keys());
    if (name === undefined || !this.bindings.has(name)) return false;
    // The current view is an exact SDK resource. Cached URIs reach the view
    // fallback only after every registered template has missed.
    return (
      uri === viewResourceUri(name, this.buildId) ||
      !templates.some((template) => template.match(uri) !== null)
    );
  }

  /** Merge generated view, visibility and launcher metadata for tools/list. */
  toolMeta(definition: ToolDefinition) {
    return buildToolUiMeta(
      definition.view?.name,
      definition.visibility,
      buildEntrypointMeta(definition),
      this.buildId
    );
  }

  /** Attach the view URI only to a successful, completed tool result. */
  toolResult(definition: ToolDefinition, result: ToolResult): ToolResult {
    if (
      !definition.view ||
      isInputRequiredResult(result) ||
      result.resultType === "task" ||
      result.isError === true
    ) {
      return result;
    }
    return {
      ...result,
      _meta: {
        ...result._meta,
        ...buildToolResultUiMeta(definition.view.name, this.buildId),
      },
    };
  }
}
