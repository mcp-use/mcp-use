/**
 * `Mcp-Param-*` header mirroring for tool parameters annotated with
 * `x-mcp-header` (SEP-2243).
 *
 * The SDK mirrors these parameters itself outside browsers, but skips the
 * mirroring in browser runtimes and does not export its helpers. This module
 * follows the SDK's encoding rules so the connector can fill that gap.
 */

const MCP_PARAM_HEADER_PREFIX = "Mcp-Param-";
const X_MCP_HEADER_KEY = "x-mcp-header";

/** RFC 9110 §5.1 `token` syntax, required of every `x-mcp-header` name. */
const RFC9110_TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/** JSON Schema `type` values the SDK accepts on an `x-mcp-header` property. */
const PERMITTED_TYPES = new Set(["string", "integer", "boolean", "number"]);

const BASE64_SENTINEL_PREFIX = "=?base64?";
const BASE64_SENTINEL_SUFFIX = "?=";

interface McpParamDeclaration {
  path: string[];
  headerName: string;
}

/**
 * Whether the SDK mirrors `x-mcp-header` parameters itself in this runtime.
 * Matches the SDK's own environment check.
 */
export function sdkMirrorsMcpParamHeaders(): boolean {
  const g = globalThis as { window?: unknown; document?: unknown };
  return g.window === undefined || g.document === undefined;
}

/**
 * Collects `x-mcp-header` declarations reachable through a chain of
 * `properties` keys. Declarations with an invalid header name or a
 * non-primitive type are skipped.
 */
function collectDeclarations(
  schema: unknown,
  path: string[],
  seen: Set<string>,
  out: McpParamDeclaration[]
): void {
  if (schema === null || typeof schema !== "object") return;
  const node = schema as Record<string, unknown>;

  const headerName = node[X_MCP_HEADER_KEY];
  if (
    path.length > 0 &&
    typeof headerName === "string" &&
    RFC9110_TOKEN.test(headerName) &&
    typeof node.type === "string" &&
    PERMITTED_TYPES.has(node.type) &&
    !seen.has(headerName.toLowerCase())
  ) {
    seen.add(headerName.toLowerCase());
    out.push({ path, headerName });
  }

  const properties = node.properties;
  if (properties !== null && typeof properties === "object") {
    for (const [key, child] of Object.entries(properties)) {
      collectDeclarations(child, [...path, key], seen, out);
    }
  }
}

function valueAtPath(root: unknown, path: string[]): unknown {
  let node = root;
  for (const key of path) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

function primitiveToString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return undefined;
    if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
      return undefined;
    }
    return String(value);
  }
  return undefined;
}

/**
 * `true` when the value cannot be sent as a plain ASCII HTTP field value:
 * it is empty, has leading or trailing whitespace, contains a character
 * outside printable ASCII or tab, or already looks like the Base64 sentinel.
 */
function needsBase64(value: string): boolean {
  if (value.length === 0) return true;
  if (
    value.startsWith(BASE64_SENTINEL_PREFIX) &&
    value.endsWith(BASE64_SENTINEL_SUFFIX)
  ) {
    return true;
  }
  if (value !== value.trim()) return true;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code === 9 || (code >= 32 && code <= 126)) continue;
    return true;
  }
  return false;
}

function utf8ToBase64(value: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(value)) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/**
 * Encodes one SEP-2243 header value, using the `=?base64?...?=` sentinel
 * when the value cannot be sent as is.
 *
 * @param value - The raw value.
 * @returns The header value.
 */
export function encodeMcpHeaderValue(value: string): string {
  return needsBase64(value)
    ? `${BASE64_SENTINEL_PREFIX}${utf8ToBase64(value)}${BASE64_SENTINEL_SUFFIX}`
    : value;
}

/**
 * Builds the `Mcp-Param-{Name}` headers for one `tools/call`.
 *
 * @param inputSchema - The tool's JSON Schema `inputSchema`.
 * @param args - The arguments being sent in the request body.
 * @returns Header names mapped to encoded values. Parameters that are
 *   absent, `null`, or not primitives are omitted.
 */
export function buildMcpParamHeaders(
  inputSchema: unknown,
  args: Record<string, unknown> | undefined
): Record<string, string> {
  const declarations: McpParamDeclaration[] = [];
  collectDeclarations(inputSchema, [], new Set(), declarations);

  const headers: Record<string, string> = {};
  for (const { path, headerName } of declarations) {
    const raw = valueAtPath(args, path);
    if (raw === undefined || raw === null) continue;
    const value = primitiveToString(raw);
    if (value === undefined) continue;
    headers[`${MCP_PARAM_HEADER_PREFIX}${headerName}`] =
      encodeMcpHeaderValue(value);
  }
  return headers;
}

const NON_REACHABLE_SUBSCHEMA_KEYWORDS = [
  "items",
  "prefixItems",
  "additionalProperties",
  "unevaluatedProperties",
  "additionalItems",
  "unevaluatedItems",
  "contains",
  "propertyNames",
  "oneOf",
  "anyOf",
  "allOf",
  "not",
  "if",
  "then",
  "else",
  "$defs",
  "definitions",
  "dependentSchemas",
  "patternProperties",
];
const OBJECT_VALUED_SUBSCHEMA_KEYWORDS = new Set([
  "$defs",
  "definitions",
  "dependentSchemas",
  "patternProperties",
]);

/** Types an `x-mcp-header` property may have and still be mirrored. */
const MIRRORABLE_TYPES = new Set(["string", "integer", "boolean", "number"]);

/**
 * Why a schema's `x-mcp-header` annotations break the Streamable HTTP rules,
 * or `undefined` when every annotation is valid (or there is none).
 *
 * An annotation is invalid when it is not on a property reached through a
 * chain of `properties` keys, its name is not a non-empty RFC 9110 token,
 * the property is not primitive-typed, or a name is repeated
 * (case-insensitively).
 */
export function xMcpHeaderViolation(schema: unknown): string | undefined {
  const seen = new Map<string, string>();
  const visit = (
    node: unknown,
    path: string[],
    reachable: boolean
  ): string | undefined => {
    if (node === null || typeof node !== "object" || Array.isArray(node))
      return undefined;
    const s = node as Record<string, unknown>;
    if (X_MCP_HEADER_KEY in s) {
      const where = path.length > 0 ? path.join(".") : "<root>";
      if (!reachable || path.length === 0)
        return `${where}: x-mcp-header is only permitted on properties reached through 'properties'`;
      const raw = s[X_MCP_HEADER_KEY];
      if (typeof raw !== "string" || raw.length === 0)
        return `${where}: x-mcp-header must be a non-empty string`;
      if (!RFC9110_TOKEN.test(raw))
        return `${where}: x-mcp-header '${raw}' is not a valid header name`;
      if (typeof s.type !== "string" || !MIRRORABLE_TYPES.has(s.type))
        return `${where}: x-mcp-header is only permitted on primitive-typed properties`;
      const prior = seen.get(raw.toLowerCase());
      if (prior !== undefined)
        return `x-mcp-header '${raw}' is declared more than once (also '${prior}')`;
      seen.set(raw.toLowerCase(), raw);
    }
    const properties = s.properties;
    if (
      properties !== null &&
      typeof properties === "object" &&
      !Array.isArray(properties)
    ) {
      for (const [key, child] of Object.entries(properties)) {
        const fault = visit(child, [...path, key], reachable);
        if (fault !== undefined) return fault;
      }
    }
    for (const k of NON_REACHABLE_SUBSCHEMA_KEYWORDS) {
      const sub = s[k];
      if (sub === undefined) continue;
      const branches = Array.isArray(sub)
        ? sub
        : sub !== null &&
            typeof sub === "object" &&
            OBJECT_VALUED_SUBSCHEMA_KEYWORDS.has(k)
          ? Object.values(sub)
          : [sub];
      for (const branch of branches) {
        const fault = visit(branch, [...path, `<${k}>`], false);
        if (fault !== undefined) return fault;
      }
    }
    return undefined;
  };
  return visit(schema, [], true);
}
