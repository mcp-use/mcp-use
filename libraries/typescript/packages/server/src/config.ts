import type { EventsOptions } from "./events/define.js";
import type {
  Icon,
  ServerExtension,
  ServerOptions,
} from "@modelcontextprotocol/server";

import type { LoggingOptions } from "./logging.js";
import type { OAuthMetadataSource, OAuthProvider } from "./oauth/index.js";
import { assertStorage } from "./oauth/guards.js";
import type { OAuthProxyStorage } from "./oauth/proxy/storage.js";
import { assertDuration, type TasksOptions } from "./tasks/define.js";
import type { SkillsOptions } from "./skills/types.js";

/**
 * Common server identity and behavior, passed to `new MCPServer(...)`.
 *
 * Includes the fields consumed by the core HTTP and OAuth resource-server
 * wiring. Other legacy configuration is added with the feature that reads it.
 */
interface BaseServerConfig {
  /** Server name reported to clients during negotiation. */
  name: string;
  /** Server version reported to clients. */
  version: string;
  /** Human-readable display name (falls back to `name`). */
  title?: string;
  /**
   * Human-readable description of the server, reported to clients as
   * implementation metadata during negotiation.
   */
  description?: string;
  /**
   * Browser favicon source.
   *
   * Accepts a safe path relative to the project `public/` directory, an
   * absolute HTTP(S) URL, or an image data URL. The selected image is served
   * at the root-level `/favicon.ico` route. When omitted, the first entry in
   * `icons` selects the favicon. An explicit value always wins; an empty
   * string is invalid.
   *
   * @defaultValue Inferred from `icons`, or no favicon when `icons` is absent
   * or empty.
   * @throws TypeError When the value is empty, uses an unsupported URL scheme,
   * or is an unsafe local path.
   *
   * @example
   * ```ts
   * new MCPServer({
   *   name: "my-server",
   *   version: "1.0.0",
   *   favicon: "brand/favicon.svg",
   * });
   * ```
   */
  favicon?: string;
  /**
   * Server icons reported to clients in MCP implementation metadata.
   *
   * Uses the official SDK {@link Icon} shape. Each `src` accepts a safe path
   * relative to `public/`, an absolute HTTP(S) URL, or an image data URL.
   * Local paths become request-scoped absolute URLs under
   * `${basePath}/_mcp-use/public/`; author order is preserved on the wire.
   * When `favicon` is omitted, the first icon in this array also selects
   * `/favicon.ico`. An empty array is valid and selects no favicon.
   *
   * @defaultValue `undefined`
   * @throws TypeError When an icon has an invalid source, MIME type, sizes,
   * or theme.
   *
   * @example
   * ```ts
   * new MCPServer({
   *   name: "my-server",
   *   version: "1.0.0",
   *   icons: [
   *     { src: "brand/icon.svg", mimeType: "image/svg+xml" },
   *     { src: "brand/icon-32.png", mimeType: "image/png", sizes: ["32x32"] },
   *   ],
   * });
   * ```
   */
  icons?: Icon[];
  /**
   * Absolute HTTP(S) URL for the server's website or documentation, reported
   * to clients in MCP implementation metadata.
   *
   * @defaultValue `undefined`
   * @throws TypeError When the value is empty, relative, or not HTTP(S).
   *
   * @example
   * ```ts
   * new MCPServer({
   *   name: "my-server",
   *   version: "1.0.0",
   *   websiteUrl: "https://example.com/my-server",
   * });
   * ```
   */
  websiteUrl?: string;
  /**
   * Server extensions, installed in order on each request-scoped
   * server. Keep shared state outside setup. Each extension owns its
   * capability and must have a unique ID, including among built-in features.
   *
   * @experimental The extension API may change in a minor release.
   */
  extensions?: readonly ServerExtension[];
  /** Usage instructions surfaced to the model by clients. */
  instructions?: string;
  /**
   * Route path the MCP endpoint is served on.
   *
   * Must be an absolute URL pathname: starts with `/`, and contains no `?`,
   * `#`, whitespace, empty path segments (`//`), or trailing slash (except
   * for the root path `/`).
   *
   * @defaultValue `"/mcp"`
   * @throws TypeError When the value fails the pathname rules above
   * (validated by {@link assertServerConfig}).
   */
  basePath?: string;
  /**
   * Hostname `listen()` binds when neither an explicit listener host nor
   * `HOST` is set. Defaults to `127.0.0.1`; localhost-class
   * binds get DNS-rebinding protection (`Host` on every request; `Origin`
   * only on non-GET/HEAD) automatically. Set `"0.0.0.0"` to serve publicly — behind a platform
   * edge (Railway, Fly, …) nothing more is needed, since the edge only
   * routes hostnames assigned to the deployment. Ignored by `server.fetch`,
   * which never binds a socket.
   */
  host?: string;
  /**
   * TCP port `listen()` binds when neither an explicit port nor `PORT` is set.
   * Use `0` to request an ephemeral port.
   *
   * @defaultValue `3000`
   */
  port?: number;
  /**
   * Extra allowed hostnames for Host-header validation (DNS-rebinding
   * protection), e.g. `["api.example.com"]`. Port-agnostic and additive:
   * localhost-class hostnames stay allowed, so local runs keep working
   * unmodified. Setting this also turns Host validation on for
   * `server.fetch`, which otherwise applies none.
   */
  allowedHosts?: string[];
  /**
   * Extra allowed origin hostnames for Origin-header validation
   * (port-agnostic, additive to the localhost-class origins). When unset,
   * Origin validation is off (SDK-aligned). When set, Origin is validated
   * only on non-GET/HEAD requests (sandboxed view iframes send `Origin: null`
   * on asset GETs; the MCP wire is POST). Requests without an `Origin` header
   * always pass (non-browser MCP clients don't send one).
   */
  allowedOrigins?: string[];
  /**
   * How 2025-era (non-envelope) requests are served.
   *
   * `"stateless"` answers each legacy request with a fresh instance over a
   * session-less streamable HTTP transport (2025 session operations — GET and
   * DELETE — and HEAD probes get an empty `204`). `"reject"` is modern-only
   * strict: legacy-classified requests are refused with the
   * unsupported-protocol-version error naming the supported revisions.
   *
   * @defaultValue `"stateless"`
   */
  legacy?: "stateless" | "reject";
  /**
   * Expose the HTML landing page without bearer authentication when OAuth is
   * configured.
   *
   * The landing page itself is always mounted at `basePath` for browser GET
   * and HEAD requests that explicitly accept `text/html`. Without OAuth it is
   * public. With OAuth, it requires a valid bearer token unless this option is
   * `true`. MCP protocol requests remain protected in either case.
   *
   * @defaultValue `false`
   */
  publicLandingPage?: boolean;
  /**
   * HTTP/MCP request logging: one summary line per request plus an indented
   * detail line naming the MCP method, its subject (tool name, resource URI,
   * prompt name), and the calling client.
   *
   * Enabled at the `info` level by default, which prints no request or
   * response payloads. Set `{ enabled: false }` to disable,
   * `{ level: "debug" }` to echo compact truncated tool/prompt input and
   * tool output on the detail line, or `{ level: "trace" }` for debug plus
   * full request/response header and body dumps. The `MCP_USE_LOG_LEVEL`
   * environment variable (`info` | `debug` | `trace`) overrides the
   * configured level.
   */
  logging?: LoggingOptions;
  /**
   * Experimental Agent Skills discovery.
   *
   * Omit this field to automatically serve a conventional `skills/`
   * directory when present. Set `false` to disable discovery even when that
   * directory exists, `true` to require it, or provide an object to require a
   * custom project-relative directory.
   *
   * @defaultValue Automatic discovery of `skills/` when present
   *
   * @example
   * ```ts
   * new MCPServer({
   *   name: "shop",
   *   version: "1.0.0",
   *   skills: { directory: "server-skills" },
   * });
   * ```
   */
  skills?: boolean | SkillsOptions;
  /**
   * Integrity verification for `requestState` echoed across
   * `input_required` rounds.
   *
   * Use the SDK's `createRequestStateCodec(...).verify` here when state
   * affects authorization, resource access, or business logic. Without a
   * verifier, {@link RequestContext.requestState} returns the raw,
   * attacker-controlled wire string.
   *
   * @defaultValue `undefined`
   */
  requestState?: ServerOptions["requestState"];
  /**
   * Optional CORS headers on every route served by `server.fetch` / `listen()`
   * (MCP endpoint, view assets, landing page, OAuth metadata). Off when omitted.
   *
   * Pair with {@link BaseServerConfig.allowedOrigins | allowedOrigins} for
   * browser clients: CORS tells the browser it may read the response; Origin
   * validation decides whether the server accepts the request.
   *
   * @example
   * ```ts
   * new MCPServer({
   *   name: "api",
   *   version: "1.0.0",
   *   allowedOrigins: ["app.example.com"],
   *   cors: {
   *     origin: "https://app.example.com",
   *     credentials: true,
   *   },
   * });
   * ```
   */
  cors?: CorsOptions;
  /**
   * MCP Events (SEP-3415 and ChatGPT webhooks): subscription storage
   * and delivery options.
   * Register events with `server.event()`.
   *
   * Experimental: MCP Events may change in a minor release.
   *
   * @experimental
   */
  events?: EventsOptions;
  /**
   * Shared store for features that keep state between requests: `tasks`, and
   * `oauthProxy` when it is the server's OAuth provider. Each can set its own
   * `storage` instead. MCP Events does not use it: set `events.store`.
   *
   * Adapters for Upstash, Redis, Postgres, Firestore, and Cloudflare are in
   * `mcp-use/oauth/storage`.
   *
   * @defaultValue `undefined`
   *
   * @example
   * ```ts
   * import { redisStorage } from "mcp-use/oauth/storage";
   *
   * new MCPServer({
   *   name: "reports",
   *   version: "1.0.0",
   *   storage: redisStorage(redis),
   *   tasks: {},
   * });
   * ```
   */
  storage?: OAuthProxyStorage;
  /**
   * Turns on MCP Tasks, which let a tool answer at once and finish its work
   * later. Pass `{}` for the defaults, then call `ctx.tasks.create()` in a
   * tool.
   *
   * Experimental: MCP Tasks may change in a minor release.
   *
   * @defaultValue `undefined` (off)
   * @experimental
   */
  tasks?: TasksOptions;
}

/**
 * CORS configuration for routes owned by the Hono application.
 *
 * Omit `cors` entirely for the current no-CORS behavior. Pass `cors: {}` to
 * enable with defaults (reflects the request `Origin` when present; wildcard
 * `origin: "*"` requires an explicit opt-in).
 */
export interface CorsOptions {
  /** @defaultValue `true` when `cors` is set; ignored when `cors` is omitted */
  enabled?: boolean;
  /** Allowed Origin(s). Reflect matching `Origin` header, or `"*"` when set. */
  origin?: string | string[] | ((origin: string | null) => string | null);
  /** @defaultValue `["GET", "HEAD", "POST", "OPTIONS"]` */
  methods?: string[];
  /** @defaultValue common MCP + JSON headers */
  allowedHeaders?: string[];
  /** @defaultValue `false` */
  credentials?: boolean;
}

/** Whether a value has the shape of an {@link OAuthProvider}. */
function isOAuthProviderLike(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const provider = value as Record<string, unknown>;
  return (
    typeof provider["createTokenVerifier"] === "function" &&
    typeof provider["mapAuthInfo"] === "function" &&
    ((typeof provider["oauthMetadata"] === "object" &&
      provider["oauthMetadata"] !== null) ||
      typeof provider["oauthMetadata"] === "function")
  );
}

/**
 * Runtime checks for optional {@link ServerConfig} fields that TypeScript
 * alone cannot enforce when values arrive from untyped call sites.
 *
 * @throws TypeError When `basePath` is present but not an absolute URL
 * pathname without empty segments, trailing slash, query, fragment, or
 * whitespace, when `skills` is not a boolean or valid configuration object,
 * when `mixedAuth` is not a boolean or is `true` without an OAuth provider
 * (a missing, `null`, or malformed `oauth` value), or when `storage` or a
 * `tasks` option is invalid.
 */
export function assertServerConfig(config: {
  basePath?: unknown;
  port?: unknown;
  skills?: unknown;
  oauth?: unknown;
  mixedAuth?: unknown;
  storage?: unknown;
  tasks?: unknown;
}): void {
  if (config.storage !== undefined) assertStorage(config.storage, "storage");
  if (config.tasks !== undefined) {
    if (typeof config.tasks !== "object" || config.tasks === null) {
      throw new TypeError("tasks must be an object");
    }
    const tasks = config.tasks as Record<string, unknown>;
    if (tasks["storage"] !== undefined) {
      assertStorage(tasks["storage"], "tasks.storage");
    }
    assertDuration(tasks["defaultTtlMs"], "tasks.defaultTtlMs");
    assertDuration(
      tasks["defaultPollIntervalMs"],
      "tasks.defaultPollIntervalMs"
    );
  }
  if (config.mixedAuth !== undefined && typeof config.mixedAuth !== "boolean") {
    throw new TypeError("mixedAuth must be a boolean");
  }
  if (config.mixedAuth === true && !isOAuthProviderLike(config.oauth)) {
    throw new TypeError(
      "mixedAuth requires an OAuth provider; set oauth on the server"
    );
  }
  if (config.basePath !== undefined) {
    if (typeof config.basePath !== "string") {
      throw new TypeError(
        "basePath must be an absolute URL pathname without empty segments, trailing slash, query, fragment, or whitespace"
      );
    }
    const { basePath } = config;
    if (
      !basePath.startsWith("/") ||
      basePath.includes("?") ||
      basePath.includes("#") ||
      /\s/.test(basePath) ||
      basePath.includes("//") ||
      (basePath.length > 1 && basePath.endsWith("/"))
    ) {
      throw new TypeError(
        "basePath must be an absolute URL pathname without empty segments, trailing slash, query, fragment, or whitespace"
      );
    }
  }
  if (
    config.port !== undefined &&
    (typeof config.port !== "number" ||
      !Number.isInteger(config.port) ||
      config.port < 0 ||
      config.port > 65535)
  ) {
    throw new TypeError("port must be an integer between 0 and 65535");
  }
  if (config.skills !== undefined && typeof config.skills !== "boolean") {
    if (
      typeof config.skills !== "object" ||
      config.skills === null ||
      Array.isArray(config.skills)
    ) {
      throw new TypeError("skills must be a boolean or configuration object");
    }
    const directory = (config.skills as Record<string, unknown>)["directory"];
    if (directory !== undefined && typeof directory !== "string") {
      throw new TypeError("skills.directory must be a string when provided");
    }
  }
}

/**
 * Server identity and behavior, passed to `new MCPServer(...)`.
 *
 * A user type other than `never` requires an OAuth provider, preventing a
 * callback from declaring authenticated context without authentication at
 * runtime. Omitting the type keeps the no-OAuth API ergonomic.
 */
export type ServerConfig<TUser = never> = BaseServerConfig &
  ([TUser] extends [never]
    ? {
        /** OAuth is unavailable when no authenticated user type is declared. */
        oauth?: undefined;
        /**
         * Mixed authentication is unavailable without an OAuth provider;
         * only `false` is accepted here.
         */
        mixedAuth?: false;
      }
    : {
        /**
         * External OAuth resource-server provider. Callback contexts receive
         * this provider's user type as `ctx.auth.user`: required in callbacks
         * that need sign-in, optional in tools whose `securitySchemes`
         * accept `noauth`.
         */
        oauth: OAuthProvider<TUser, OAuthMetadataSource>;
        /**
         * Serve signed-out and signed-in tools from one endpoint.
         *
         * When `true`, anyone can connect and list tools, resources, and
         * prompts without a token. It does not make anything public: only
         * tools whose `securitySchemes` include `noauth` run signed out, and
         * the tools' views load signed out so hosts can render them. Other
         * tools, and every other resource and prompt, still require sign-in
         * with the provider's `requiredScopes`. A token that is sent is
         * always verified, and an invalid or expired one is refused with
         * `401`, even on `noauth` tools.
         *
         * When `false` or omitted, every request to the MCP endpoint needs a
         * valid token.
         *
         * @defaultValue `false`
         */
        mixedAuth?: boolean;
      });
