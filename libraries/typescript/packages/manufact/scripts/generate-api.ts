/**
 * Generates `src/api/ManufactApi.gen.ts`, the typed Manufact Cloud client,
 * from Cloud's OpenAPI document with `@effect/openapi-generator`.
 *
 *   bun scripts/generate-api.ts                # read the live spec, write the client
 *   bun scripts/generate-api.ts --check        # fail when the client is out of date
 *   bun scripts/generate-api.ts --spec <FILE>  # read a saved spec instead
 *
 * The CLI owns a small contract with Cloud rather than the whole document:
 *
 * - Only the operations in `operations` are generated, under stable names.
 * - Each response keeps only the fields in its `fields` tree. A field the
 *   spec no longer has fails generation, so `--check` catches a Cloud change
 *   that would break the CLI before users do. Unknown fields still pass
 *   through at runtime, so `--json` mirrors the API.
 * - Error responses are dropped unless listed in `errors`: the CLI maps every
 *   failed status in one place (`src/api/CloudApi.ts`), and a proxy's HTML
 *   error page must not turn into a decoding error.
 * - `"nullable"` marks a field the spec types as non-null that Cloud returns
 *   as `null`. Generation fails once the spec gets it right, so the override
 *   is removed rather than forgotten.
 * - The device login endpoints come from Better Auth and are missing from the
 *   spec, so `deviceOperations` describes them. Generation fails once Cloud
 *   documents them.
 */
import * as OpenApiGenerator from "@effect/openapi-generator/OpenApiGenerator";
import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Console, Effect, FileSystem, Path, Predicate, Schema } from "effect";
import type { OpenAPISpec } from "effect/http-api/OpenApi";

const DEFAULT_SPEC = "https://cloud.manufact.com/openapi.json";
const OUTPUT = "src/api/ManufactApi.gen.ts";

type Fields = { readonly [name: string]: true | "nullable" | Fields };

interface Operation {
  readonly name: string;
  readonly method: "get" | "post" | "delete";
  readonly path: string;
  /** Query parameters the CLI sends. Others are dropped. */
  readonly params?: ReadonlyArray<string>;
  /** Request body fields the CLI sends. */
  readonly body?: ReadonlyArray<string>;
  /** Response fields the CLI reads. */
  readonly fields: Fields;
  /** Error statuses to decode with the spec's schema. */
  readonly errors?: ReadonlyArray<string>;
}

const deployment: Fields = {
  id: true,
  name: true,
  status: true,
  error: true,
  serverId: true,
  organizationId: true,
  isProductionDeployment: true,
  deploymentTrigger: true,
  gitBranch: true,
  gitCommitSha: true,
  gitCommitMessage: true,
  mcpUrl: true,
  createdAt: true,
  buildStartedAt: "nullable",
  buildCompletedAt: "nullable",
};

const operations: ReadonlyArray<Operation> = [
  {
    name: "getSession",
    method: "get",
    path: "/api/auth/get-session",
    fields: { user: { id: true, email: true, name: true } },
  },
  {
    name: "createApiKey",
    method: "post",
    path: "/api/auth/api-key/create",
    body: ["name", "prefix"],
    fields: { id: true, key: true, name: true },
  },
  {
    name: "deleteApiKey",
    method: "post",
    path: "/api/auth/api-key/delete",
    body: ["keyId"],
    fields: { success: true },
  },
  {
    name: "listOrganizations",
    method: "get",
    path: "/api/v1/organizations",
    fields: { organizations: { id: true, name: true, slug: true, role: true } },
  },
  {
    name: "getUserPreferences",
    method: "get",
    path: "/api/v1/user-preferences",
    fields: { defaultOrganizationId: true },
  },
  {
    name: "getServer",
    method: "get",
    path: "/api/v1/servers/{id}",
    fields: {
      id: true,
      slug: true,
      name: true,
      organizationId: true,
      activeDeploymentId: true,
    },
  },
  {
    name: "listDeployments",
    method: "get",
    path: "/api/v1/deployments",
    params: ["organizationId", "serverId", "limit", "skip"],
    fields: { items: deployment, total: true, limit: true, skip: true },
  },
  {
    name: "getDeployment",
    method: "get",
    path: "/api/v1/deployments/{id}",
    fields: deployment,
  },
  {
    name: "deleteDeployment",
    method: "delete",
    path: "/api/v1/deployments/{id}",
    fields: { success: true },
  },
  {
    name: "promoteDeployment",
    method: "post",
    path: "/api/v1/deployments/{id}/activate",
    fields: deployment,
  },
];

const json = (schema: object) => ({
  content: { "application/json": { schema } },
});

const deviceOperations = {
  "/api/auth/device/code": {
    post: {
      operationId: "requestDeviceCode",
      summary: "Start a device login (RFC 8628)",
      requestBody: {
        required: true,
        ...json({
          type: "object",
          properties: {
            client_id: { type: "string" },
            scope: { type: "string" },
          },
          required: ["client_id"],
        }),
      },
      responses: {
        "200": {
          description: "A new device code",
          ...json({
            type: "object",
            properties: {
              device_code: { type: "string" },
              user_code: { type: "string" },
              verification_uri: { type: "string" },
              verification_uri_complete: { type: "string" },
              expires_in: { type: "integer" },
              interval: { type: "integer" },
            },
            required: [
              "device_code",
              "user_code",
              "verification_uri",
              "expires_in",
              "interval",
            ],
          }),
        },
      },
    },
  },
  "/api/auth/device/token": {
    post: {
      operationId: "pollDeviceToken",
      summary: "Exchange an approved device code for a session token",
      requestBody: {
        required: true,
        ...json({
          type: "object",
          properties: {
            grant_type: { type: "string" },
            device_code: { type: "string" },
            client_id: { type: "string" },
          },
          required: ["grant_type", "device_code", "client_id"],
        }),
      },
      responses: {
        "200": {
          description: "The device code was approved",
          ...json({
            type: "object",
            properties: { access_token: { type: "string" } },
            required: ["access_token"],
          }),
        },
        "400": {
          description: "Pending, slowed down, denied, expired, or invalid",
          ...json({
            type: "object",
            properties: {
              error: { type: "string" },
              error_description: { type: "string" },
            },
            required: ["error"],
          }),
        },
      },
    },
  },
};

class SpecError extends Schema.TaggedError<SpecError>()("SpecError", {
  message: Schema.String,
}) {}

type Json = Record<string, unknown>;

const isJson = (value: unknown): value is Json =>
  Predicate.isObject(value) && !Array.isArray(value);

/**
 * Keep only `fields` from a response schema, following `$ref`s, arrays, and
 * nullable unions. The result is self-contained: components aren't needed.
 */
const pickFields = (
  spec: Json,
  schema: Json,
  fields: Fields,
  at: string
): Json => {
  const ref = schema["$ref"];
  if (Predicate.isString(ref)) {
    return pickFields(spec, resolveRef(spec, ref, at), fields, at);
  }
  for (const key of ["anyOf", "oneOf"] as const) {
    const branches = schema[key];
    if (Array.isArray(branches)) {
      return {
        [key]: branches.map((branch: Json) =>
          branch["type"] === "null"
            ? branch
            : pickFields(spec, branch, fields, at)
        ),
      };
    }
  }
  if (isJson(schema["items"])) {
    return { ...schema, items: pickFields(spec, schema["items"], fields, at) };
  }
  const properties = schema["properties"];
  if (!isJson(properties)) {
    throw new SpecError({ message: `${at} is not an object in the spec.` });
  }
  const required = Array.isArray(schema["required"])
    ? (schema["required"] as ReadonlyArray<string>)
    : [];
  const picked: Json = {};
  for (const [name, keep] of Object.entries(fields)) {
    const property = properties[name];
    const path = `${at}.${name}`;
    if (!isJson(property)) {
      throw new SpecError({
        message: `${path} is missing from the spec. The CLI reads it.`,
      });
    }
    picked[name] =
      keep === true
        ? withoutPatterns(property)
        : keep === "nullable"
          ? nullable(property, path)
          : pickFields(spec, property, keep, path);
  }
  return {
    // Keep `["object", "null"]`: a nullable response stays nullable.
    type: schema["type"] ?? "object",
    properties: picked,
    required: required.filter((name) => name in fields),
  };
};

const resolveRef = (spec: Json, ref: string, at: string): Json => {
  const target = ref
    .replace(/^#\//, "")
    .split("/")
    .reduce<unknown>(
      (node, key) => (isJson(node) ? node[key] : undefined),
      spec
    );
  if (!isJson(target)) {
    throw new SpecError({ message: `${at} refers to missing ${ref}.` });
  }
  return target;
};

/** The spec's patterns describe how Cloud formats values; don't enforce them. */
const withoutPatterns = (schema: Json): Json =>
  Object.fromEntries(
    Object.entries(schema)
      .filter(([key]) => key !== "pattern")
      .map(([key, value]) => [
        key,
        Array.isArray(value)
          ? value.map((item) => (isJson(item) ? withoutPatterns(item) : item))
          : isJson(value)
            ? withoutPatterns(value)
            : value,
      ])
  );

const nullable = (schema: Json, at: string): Json => {
  const type = schema["type"];
  const alreadyNullable =
    (Array.isArray(type) && type.includes("null")) ||
    (Array.isArray(schema["anyOf"]) &&
      schema["anyOf"].some((branch: Json) => branch["type"] === "null"));
  if (alreadyNullable) {
    throw new SpecError({
      message: `${at} is nullable in the spec now. Mark it \`true\` instead of "nullable".`,
    });
  }
  return { anyOf: [withoutPatterns(schema), { type: "null" }] };
};

const scope = (spec: Json): Json => {
  const paths = spec["paths"];
  if (!isJson(paths))
    throw new SpecError({ message: "The spec has no paths." });
  const scoped: Record<string, Json> = {};
  for (const operation of operations) {
    const at = `${operation.method.toUpperCase()} ${operation.path}`;
    const source = isJson(paths[operation.path])
      ? (paths[operation.path] as Json)[operation.method]
      : undefined;
    if (!isJson(source)) {
      throw new SpecError({ message: `${at} is missing from the spec.` });
    }
    const responses = isJson(source["responses"]) ? source["responses"] : {};
    const kept: Json = {};
    for (const [status, response] of Object.entries(responses)) {
      if (!isJson(response)) continue;
      const success = status.startsWith("2");
      if (!success && !operation.errors?.includes(status)) continue;
      const schema = jsonSchema(response);
      kept[status] =
        success && schema !== undefined
          ? {
              ...response,
              ...json(
                pickFields(spec, schema, operation.fields, operation.name)
              ),
            }
          : response;
    }
    if (!Object.keys(kept).some((status) => status.startsWith("2"))) {
      throw new SpecError({ message: `${at} has no success response.` });
    }
    const parameters = Array.isArray(source["parameters"])
      ? (source["parameters"] as ReadonlyArray<Json>).filter(
          (parameter) =>
            parameter["in"] === "path" ||
            (operation.params ?? []).includes(String(parameter["name"]))
        )
      : [];
    for (const name of operation.params ?? []) {
      if (!parameters.some((parameter) => parameter["name"] === name)) {
        throw new SpecError({
          message: `${at} no longer accepts the ${name} parameter.`,
        });
      }
    }
    const requestBody = operation.body
      ? scopeBody(spec, source, operation.body, at)
      : undefined;
    scoped[operation.path] = {
      ...scoped[operation.path],
      [operation.method]: {
        operationId: operation.name,
        summary: source["summary"],
        description: source["description"],
        parameters: parameters.map(withoutPatterns),
        ...(requestBody ? { requestBody } : {}),
        responses: kept,
      },
    };
  }
  for (const path of Object.keys(deviceOperations)) {
    if (path in paths) {
      throw new SpecError({
        message: `The spec documents ${path} now. Generate it like the other operations and drop it from deviceOperations.`,
      });
    }
  }
  return {
    openapi: spec["openapi"],
    info: spec["info"],
    paths: { ...scoped, ...deviceOperations },
  };
};

const jsonSchema = (holder: Json): Json | undefined => {
  const content = holder["content"];
  if (!isJson(content)) return undefined;
  const media = content["application/json"];
  return isJson(media) && isJson(media["schema"]) ? media["schema"] : undefined;
};

const scopeBody = (
  spec: Json,
  source: Json,
  fields: ReadonlyArray<string>,
  at: string
): Json => {
  const body = isJson(source["requestBody"]) ? source["requestBody"] : {};
  const schema = jsonSchema(body);
  if (schema === undefined) {
    throw new SpecError({ message: `${at} has no JSON request body.` });
  }
  const keep = Object.fromEntries(fields.map((name) => [name, true] as const));
  return { ...body, ...json(pickFields(spec, schema, keep, `${at} body`)) };
};

const HEADER = [
  "// Generated by scripts/generate-api.ts from Cloud's OpenAPI document. Do not edit.",
  "// Regenerate with `pnpm api:generate`; `pnpm api:check` fails when it is stale.",
  "/* eslint-disable */",
  "",
].join("\n");

const loadSpec = Effect.fn("loadSpec")(function* (source: string) {
  if (/^https?:\/\//.test(source)) {
    const response = yield* Effect.tryPromise(() => fetch(source));
    if (!response.ok) {
      return yield* new SpecError({
        message: `Couldn't fetch ${source} (HTTP ${response.status}).`,
      });
    }
    return yield* Effect.tryPromise(() => response.json() as Promise<unknown>);
  }
  const fs = yield* FileSystem.FileSystem;
  return JSON.parse(yield* fs.readFileString(source)) as unknown;
});

const main = Effect.gen(function* () {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const specIndex = args.indexOf("--spec");
  const source = specIndex >= 0 ? (args[specIndex + 1] ?? "") : DEFAULT_SPEC;

  const spec = yield* loadSpec(source);
  if (!isJson(spec)) {
    return yield* new SpecError({
      message: `${source} isn't an OpenAPI document.`,
    });
  }
  const scoped = yield* Effect.try({
    try: () => scope(spec),
    catch: (error) =>
      error instanceof SpecError
        ? error
        : new SpecError({ message: String(error) }),
  });

  const generator = yield* OpenApiGenerator.OpenApiGenerator;
  const generated = yield* generator.generate(
    scoped as unknown as OpenAPISpec,
    {
      name: "ManufactApi",
      format: "httpclient",
      onWarning: (warning) => {
        console.error(OpenApiGenerator.formatWarning(warning));
      },
    }
  );
  const output = HEADER + generated;

  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = path.join(import.meta.dir, "..", OUTPUT);
  if (check) {
    const current = yield* fs
      .readFileString(target)
      .pipe(Effect.orElseSucceed(() => ""));
    if (current !== output) {
      return yield* new SpecError({
        message: `${OUTPUT} is out of date with ${source}. Run \`pnpm api:generate\` and review the diff.`,
      });
    }
    return yield* Console.log(`${OUTPUT} is up to date.`);
  }
  yield* fs.writeFileString(target, output);
  yield* Console.log(`Wrote ${OUTPUT}.`);
});

main.pipe(
  Effect.catchTag("SpecError", (error) =>
    Effect.andThen(Console.error(error.message), Effect.fail(error))
  ),
  Effect.provide([OpenApiGenerator.layerTransformerSchema, BunServices.layer]),
  BunRuntime.runMain({ disableErrorReporting: true })
);
