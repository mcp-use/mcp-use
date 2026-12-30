/**
 * Client-side helpers for MCP elicitation (form/URL mode).
 *
 * The server sends `requestedSchema` as JSON Schema. These helpers provide
 * defaults extraction, validation (via Zod's `z.fromJSONSchema`), and typed
 * ElicitResult builders.
 */

import type {
  ElicitRequestFormParams,
  ElicitRequestURLParams,
  ElicitResult,
} from "@modelcontextprotocol/client";
import { z } from "zod";

/** Content shape for ElicitResult when action is "accept". */
export type ElicitContent = Record<
  string,
  string | number | boolean | string[]
>;

/** Result of validate(params, content). */
export type ElicitValidationResult = {
  /** Whether the submitted content satisfies the requested schema. */
  valid: boolean;
  /** Validation error messages when `valid` is `false`. */
  errors?: string[];
};

type ElicitParams = ElicitRequestFormParams | ElicitRequestURLParams;

function hasRequestedSchema(
  params: ElicitParams
): params is ElicitRequestFormParams & { requestedSchema: object } {
  return "requestedSchema" in params && params.requestedSchema != null;
}

/**
 * Get default values from the elicitation request's requestedSchema (form mode).
 * For URL mode or when no schema is present, returns an empty object.
 */
export function getDefaults(params: ElicitParams): ElicitContent {
  const content: ElicitContent = {};
  if (!hasRequestedSchema(params)) return content;
  const schema = params.requestedSchema as Record<string, unknown>;
  const properties = (schema.properties ?? {}) as Record<string, unknown>;
  for (const [fieldName, fieldSchema] of Object.entries(properties)) {
    const field = fieldSchema as Record<string, unknown>;
    if ("default" in field) {
      const v = field.default;
      if (
        typeof v === "string" ||
        typeof v === "number" ||
        typeof v === "boolean" ||
        (Array.isArray(v) && v.every((x) => typeof x === "string"))
      ) {
        content[fieldName] = v as string | number | boolean | string[];
      }
    }
  }
  return content;
}

/**
 * Merge partial content with schema defaults. Keys present in partial are kept;
 * missing keys are filled from requestedSchema.properties[*].default.
 */
export function applyDefaults(
  params: ElicitParams,
  partial?: ElicitContent
): ElicitContent {
  const defaults = getDefaults(params);
  if (partial == null) return defaults;
  return { ...defaults, ...partial };
}

/**
 * Return an ElicitResult that accepts with content built from schema defaults.
 */
export function acceptWithDefaults(params: ElicitParams): ElicitResult {
  return { action: "accept", content: getDefaults(params) };
}

/**
 * Return an ElicitResult that accepts with the given content.
 */
export function accept(content: ElicitContent): ElicitResult {
  return { action: "accept", content };
}

/**
 * Return an ElicitResult that declines the elicitation (user chose not to provide).
 * Optional reason is for logging; the SDK result is `{ action: "decline" }`.
 */
export function decline(_reason?: string): ElicitResult {
  return { action: "decline" };
}

/**
 * Return an ElicitResult that cancels the elicitation (user cancelled the operation).
 */
export function cancel(): ElicitResult {
  return { action: "cancel" };
}

/** Length bounds for one string property. */
type StringLengthBounds = { minLength?: number; maxLength?: number };

/**
 * Remove minLength/maxLength from top-level string properties so Zod does not
 * apply them, and return those bounds for checkStringLengths().
 *
 * JSON Schema measures these keywords in characters (Unicode code points).
 * Some Zod 4 releases (for example 4.4.3) count UTF-16 code units instead, so
 * a single emoji fails maxLength: 1 and passes minLength: 2. Zod is a peer
 * dependency, so the version an app installs would otherwise decide the result.
 * MCP form elicitation only allows flat primitive properties, so checking
 * top-level properties covers every case.
 */
function splitStringLengthBounds<T extends object>(
  requestedSchema: T
): {
  schema: T;
  bounds: Map<string, StringLengthBounds>;
} {
  const bounds = new Map<string, StringLengthBounds>();
  const properties = (requestedSchema as Record<string, unknown>).properties;
  if (properties == null || typeof properties !== "object") {
    return { schema: requestedSchema, bounds };
  }

  // Null prototype so any property name, including "__proto__", becomes an
  // own key instead of setting the prototype of a plain object.
  const remaining = Object.create(null) as Record<string, unknown>;
  for (const [name, property] of Object.entries(properties)) {
    if (property == null || typeof property !== "object") {
      remaining[name] = property;
      continue;
    }
    const { minLength, maxLength, ...rest } = property as Record<
      string,
      unknown
    >;
    if (typeof minLength !== "number" && typeof maxLength !== "number") {
      remaining[name] = property;
      continue;
    }
    bounds.set(name, {
      minLength: typeof minLength === "number" ? minLength : undefined,
      maxLength: typeof maxLength === "number" ? maxLength : undefined,
    });
    remaining[name] = rest;
  }
  return { schema: { ...requestedSchema, properties: remaining }, bounds };
}

/** Number of Unicode code points in a string, without building an array. */
function codePointLength(value: string): number {
  let length = 0;
  for (const _char of value) {
    length += 1;
  }
  return length;
}

/** Check string values against length bounds, counting code points. */
function checkStringLengths(
  bounds: Map<string, StringLengthBounds>,
  content: ElicitContent
): string[] {
  const errors: string[] = [];
  for (const [name, { minLength, maxLength }] of bounds) {
    const value = content[name];
    // Type mismatches are reported by Zod, so only strings are measured here.
    if (typeof value !== "string") continue;
    const length = codePointLength(value);
    if (minLength !== undefined && length < minLength) {
      errors.push(
        `${name}: Too small: expected string to have >=${minLength} characters`
      );
    }
    if (maxLength !== undefined && length > maxLength) {
      errors.push(
        `${name}: Too big: expected string to have <=${maxLength} characters`
      );
    }
  }
  return errors;
}

/**
 * Validate content against the request's requestedSchema using Zod.
 * Converts requestedSchema (JSON Schema) via `z.fromJSONSchema`, then
 * safeParse(content). String length bounds on top-level properties are checked
 * separately so they count code points on every Zod version. If conversion
 * fails, returns `{ valid: false, errors: ["Unsupported or invalid schema"] }`.
 */
export function validate(
  params: ElicitParams,
  content: ElicitContent
): ElicitValidationResult {
  if (!hasRequestedSchema(params)) {
    return { valid: true };
  }
  try {
    const { schema, bounds } = splitStringLengthBounds(params.requestedSchema);
    const zodSchema = z.fromJSONSchema(schema);
    const result = zodSchema.safeParse(content);
    const errors: string[] = result.success
      ? []
      : result.error.issues.map((i) =>
          i.path.length > 0 ? `${i.path.join(".")}: ${i.message}` : i.message
        );
    errors.push(...checkStringLengths(bounds, content));
    return errors.length === 0 ? { valid: true } : { valid: false, errors };
  } catch {
    return { valid: false, errors: ["Unsupported or invalid schema"] };
  }
}
